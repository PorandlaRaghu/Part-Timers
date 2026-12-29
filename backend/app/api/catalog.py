"""Catalog API: services, restaurants, menu items, products, cart CRUD, coupon & checkout."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.bookings import CreateBookingRequest, create_booking_internal
from app.core.security import require_customer
from app.db.database import get_db
from app.db.models import (
    CartItem,
    Customer,
    MenuItem,
    Product,
    Restaurant,
    Service,
    ShoppingCart,
    User,
)

router = APIRouter(prefix="/api/catalog", tags=["Catalog & Cart"])

DEMO_COUPONS = {
    "PARTTIMERS50": {"type": "flat", "value": 50.0, "min_order": 149.0},
    "WORKON50": {"type": "flat", "value": 50.0, "min_order": 149.0},
    "SAVE20": {"type": "percent", "value": 20.0, "max_discount": 100.0, "min_order": 199.0},
    "BIRYANI75": {"type": "flat", "value": 75.0, "min_order": 249.0},
}


class AddCartItemRequest(BaseModel):
    item_type: str  # menu_item | product
    item_id: int
    quantity: int = Field(default=1, ge=1, le=20)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=20)


class ApplyCouponRequest(BaseModel):
    coupon_code: str


class CheckoutRequest(BaseModel):
    drop_address: str
    drop_lat: float = 17.4486
    drop_lng: float = 78.3908
    payment_method: str = "upi"
    notes: Optional[str] = None


def _get_or_create_cart(customer_id: int, db: Session) -> ShoppingCart:
    cart = db.query(ShoppingCart).filter(ShoppingCart.customer_id == customer_id).first()
    if not cart:
        cart = ShoppingCart(customer_id=customer_id, cart_type="food")
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def _serialize_cart(cart: ShoppingCart, db: Session) -> Dict[str, Any]:
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    subtotal = round(sum(i.unit_price * i.quantity for i in items), 2)
    discount = min(cart.discount_amount or 0.0, subtotal)
    delivery_fee = 29.0 if subtotal > 0 else 0.0
    total = round(max(0.0, subtotal + delivery_fee - discount), 2)
    return {
        "id": cart.id,
        "cart_type": cart.cart_type,
        "restaurant_id": cart.restaurant_id,
        "coupon_code": cart.coupon_code,
        "items": [
            {
                "id": i.id,
                "item_type": i.item_type,
                "menu_item_id": i.menu_item_id,
                "product_id": i.product_id,
                "name": i.name,
                "unit_price": i.unit_price,
                "quantity": i.quantity,
                "line_total": round(i.unit_price * i.quantity, 2),
                "image_url": i.image_url,
            }
            for i in items
        ],
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "discount_amount": round(discount, 2),
        "total": total,
    }


@router.get("/services")
def list_services(db: Session = Depends(get_db)):
    rows = db.query(Service).filter(Service.is_active.is_(True)).all()
    return [
        {
            "id": s.id,
            "code": s.code,
            "name": s.name,
            "category": s.category,
            "description": s.description,
            "icon": s.icon,
            "base_fare": s.base_fare,
            "per_km_rate": s.per_km_rate,
            "per_min_rate": s.per_min_rate,
            "min_fare": s.min_fare,
            "estimated_wait_min": s.estimated_wait_min,
        }
        for s in rows
    ]


@router.get("/restaurants")
def list_restaurants(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    min_rating: Optional[float] = Query(default=None),
    max_delivery_min: Optional[int] = Query(default=None),
    veg_only: Optional[bool] = Query(default=None),
    max_price: Optional[float] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Restaurant).filter(Restaurant.is_open.is_(True))
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            (Restaurant.name.ilike(like))
            | (Restaurant.cuisine.ilike(like))
            | (Restaurant.category.ilike(like))
            | (Restaurant.area.ilike(like))
        )
    if category:
        query = query.filter(Restaurant.category.ilike(f"%{category.strip()}%"))
    if min_rating is not None:
        query = query.filter(Restaurant.rating >= min_rating)
    if max_delivery_min is not None:
        query = query.filter(Restaurant.delivery_time_min <= max_delivery_min)
    if veg_only:
        query = query.filter(Restaurant.is_pure_veg.is_(True))
    if max_price is not None:
        query = query.filter(Restaurant.avg_price_for_two <= max_price)
    rows = query.order_by(Restaurant.rating.desc()).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "cuisine": r.cuisine,
            "category": r.category,
            "area": r.area,
            "address": r.address,
            "lat": r.lat,
            "lng": r.lng,
            "rating": r.rating,
            "delivery_time_min": r.delivery_time_min,
            "avg_price_for_two": r.avg_price_for_two,
            "is_pure_veg": r.is_pure_veg,
            "offer_text": r.offer_text,
            "image_url": r.image_url,
        }
        for r in rows
    ]


@router.get("/restaurants/{restaurant_id}/menu")
def get_restaurant_menu(restaurant_id: int, db: Session = Depends(get_db)):
    r = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    items = (
        db.query(MenuItem)
        .filter(MenuItem.restaurant_id == r.id, MenuItem.is_available.is_(True))
        .all()
    )
    return {
        "restaurant": {
            "id": r.id,
            "name": r.name,
            "cuisine": r.cuisine,
            "rating": r.rating,
            "delivery_time_min": r.delivery_time_min,
            "is_pure_veg": r.is_pure_veg,
            "address": r.address,
            "offer_text": r.offer_text,
            "image_url": r.image_url,
        },
        "items": [
            {
                "id": m.id,
                "restaurant_id": m.restaurant_id,
                "name": m.name,
                "description": m.description,
                "category": m.category,
                "price": m.price,
                "is_veg": m.is_veg,
                "is_bestseller": m.is_bestseller,
                "rating": m.rating,
                "image_url": m.image_url,
            }
            for m in items
        ],
    }


@router.get("/products")
def list_products(
    store_type: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Product).filter(Product.is_available.is_(True))
    if store_type:
        query = query.filter(Product.store_type == store_type.strip().lower())
    if category:
        query = query.filter(Product.category.ilike(f"%{category.strip()}%"))
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((Product.name.ilike(like)) | (Product.category.ilike(like)))
    rows = query.order_by(Product.category.asc(), Product.name.asc()).all()
    return [
        {
            "id": p.id,
            "sku": p.sku,
            "name": p.name,
            "store_type": p.store_type,
            "category": p.category,
            "unit": p.unit,
            "price": p.price,
            "mrp": p.mrp,
            "stock_qty": p.stock_qty,
            "is_veg": p.is_veg,
            "delivery_time_min": p.delivery_time_min,
            "description": p.description,
            "image_url": p.image_url,
        }
        for p in rows
    ]


@router.get("/cart")
def get_cart(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer profile not found")
    cart = _get_or_create_cart(c.id, db)
    return _serialize_cart(cart, db)


@router.post("/cart/items")
def add_to_cart(
    req: AddCartItemRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer profile not found")
    cart = _get_or_create_cart(c.id, db)

    if req.item_type == "menu_item":
        m = db.query(MenuItem).filter(MenuItem.id == req.item_id, MenuItem.is_available.is_(True)).first()
        if not m:
            raise HTTPException(status_code=404, detail="Menu item not found")
        cart.cart_type = "food"
        cart.restaurant_id = m.restaurant_id
        existing = (
            db.query(CartItem)
            .filter(CartItem.cart_id == cart.id, CartItem.menu_item_id == m.id)
            .first()
        )
        if existing:
            existing.quantity += req.quantity
        else:
            db.add(
                CartItem(
                    cart_id=cart.id,
                    item_type="menu_item",
                    menu_item_id=m.id,
                    name=m.name,
                    unit_price=m.price,
                    quantity=req.quantity,
                    image_url=m.image_url,
                )
            )
    elif req.item_type == "product":
        p = db.query(Product).filter(Product.id == req.item_id, Product.is_available.is_(True)).first()
        if not p:
            raise HTTPException(status_code=404, detail="Product not found")
        cart.cart_type = p.store_type if p.store_type in ("quick", "grocery") else "grocery"
        existing = (
            db.query(CartItem)
            .filter(CartItem.cart_id == cart.id, CartItem.product_id == p.id)
            .first()
        )
        if existing:
            existing.quantity += req.quantity
        else:
            db.add(
                CartItem(
                    cart_id=cart.id,
                    item_type="product",
                    product_id=p.id,
                    name=f"{p.name} ({p.unit})",
                    unit_price=p.price,
                    quantity=req.quantity,
                    image_url=p.image_url,
                )
            )
    else:
        raise HTTPException(status_code=400, detail="item_type must be menu_item or product")

    db.commit()
    return _serialize_cart(cart, db)


@router.put("/cart/items/{cart_item_id}")
def update_cart_item(
    cart_item_id: int,
    req: UpdateCartItemRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    cart = _get_or_create_cart(c.id, db)
    item = (
        db.query(CartItem)
        .filter(CartItem.id == cart_item_id, CartItem.cart_id == cart.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Cart item not found")
    if req.quantity == 0:
        db.delete(item)
    else:
        item.quantity = req.quantity
    db.commit()
    return _serialize_cart(cart, db)


@router.delete("/cart")
def clear_cart(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    cart = _get_or_create_cart(c.id, db)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.coupon_code = None
    cart.discount_amount = 0.0
    cart.restaurant_id = None
    db.commit()
    return _serialize_cart(cart, db)


@router.post("/cart/coupon")
def apply_coupon(
    req: ApplyCouponRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    code = req.coupon_code.strip().upper()
    rule = DEMO_COUPONS.get(code)
    if not rule:
        raise HTTPException(status_code=400, detail="Invalid coupon code (try PARTTIMERS50, WORKON50, or SAVE20)")
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    cart = _get_or_create_cart(c.id, db)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    subtotal = sum(i.unit_price * i.quantity for i in items)
    if subtotal < rule["min_order"]:
        raise HTTPException(
            status_code=400,
            detail=f"Minimum order ₹{rule['min_order']:.0f} required for {code}",
        )
    if rule["type"] == "flat":
        discount = rule["value"]
    else:
        discount = min(rule["max_discount"], subtotal * (rule["value"] / 100.0))
    cart.coupon_code = code
    cart.discount_amount = round(discount, 2)
    db.commit()
    return _serialize_cart(cart, db)


@router.post("/cart/checkout")
async def checkout_cart(
    req: CheckoutRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    cart = _get_or_create_cart(c.id, db)
    items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    if not items:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    subtotal = round(sum(i.unit_price * i.quantity for i in items), 2)
    pickup_address = "WorkOn Quick Store, Madhapur, Hyderabad"
    pickup_lat, pickup_lng = 17.4472, 78.3890
    if cart.restaurant_id:
        r = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
        if r:
            pickup_address = f"{r.name}, {r.area}"
            pickup_lat, pickup_lng = r.lat, r.lng

    summary = [{"name": i.name, "qty": i.quantity, "price": i.unit_price} for i in items]
    booking = await create_booking_internal(
        db,
        c,
        current_user,
        CreateBookingRequest(
            service_type=cart.cart_type if cart.cart_type in ("food", "quick", "grocery") else "food",
            pickup_address=pickup_address,
            pickup_lat=pickup_lat,
            pickup_lng=pickup_lng,
            drop_address=req.drop_address,
            drop_lat=req.drop_lat,
            drop_lng=req.drop_lng,
            payment_method=req.payment_method,
            items_total=subtotal,
            items_summary=summary,
            restaurant_id=cart.restaurant_id,
            coupon_code=cart.coupon_code,
            discount_amount=cart.discount_amount or 0.0,
            notes=req.notes,
        ),
    )

    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.coupon_code = None
    cart.discount_amount = 0.0
    cart.restaurant_id = None
    db.commit()
    return booking
