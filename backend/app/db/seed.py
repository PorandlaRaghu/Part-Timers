"""Seed script populating clearly-labeled Hyderabad demo data for WorkOn AI."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.models import (
    AISetting,
    AIUsageLog,
    AdminUser,
    Booking,
    BookingStatusHistory,
    Complaint,
    Customer,
    Incentive,
    InsurancePolicy,
    Location,
    MenuItem,
    Notification,
    Payment,
    PlatformSetting,
    Product,
    Restaurant,
    Review,
    Service,
    User,
    Vehicle,
    Worker,
    WorkerDocument,
    WorkerEarning,
)


def seed_database(db: Session) -> None:
    """Idempotently populate demo data if users table is empty."""
    if db.query(User).filter(User.email == "admin@workon.ai").first():
        return

    now = datetime.now(timezone.utc)

    # --- Users ---
    admin_user = User(
        email="admin@workon.ai",
        phone="9000000001",
        full_name="Part-Timers Admin (Demo)",
        password_hash=hash_password("Admin@12345"),
        role="admin",
        preferred_language="en",
        is_active=True,
        is_phone_verified=True,
    )
    customer_user = User(
        email="rahul@workon.ai",
        phone="9876543210",
        full_name="Rahul Reddy (Demo)",
        password_hash=hash_password("Customer@123"),
        role="customer",
        preferred_language="en",
        is_active=True,
        is_phone_verified=True,
    )
    customer_user_2 = User(
        email="ananya@workon.ai",
        phone="9876543211",
        full_name="Ananya Rao (Demo)",
        password_hash=hash_password("Customer@123"),
        role="customer",
        preferred_language="te",
        is_active=True,
        is_phone_verified=True,
    )
    worker_user_1 = User(
        email="ravi@workon.ai",
        phone="9123456780",
        full_name="Ravi Kumar (Demo)",
        password_hash=hash_password("Worker@123"),
        role="worker",
        preferred_language="en",
        is_active=True,
        is_phone_verified=True,
    )
    worker_user_2 = User(
        email="suresh@workon.ai",
        phone="9123456781",
        full_name="Suresh Babu (Demo Pending)",
        password_hash=hash_password("Worker@123"),
        role="worker",
        preferred_language="te",
        is_active=True,
        is_phone_verified=True,
    )
    worker_user_3 = User(
        email="karthik@workon.ai",
        phone="9123456782",
        full_name="Karthik Varma (Demo)",
        password_hash=hash_password("Worker@123"),
        role="worker",
        preferred_language="hi",
        is_active=True,
        is_phone_verified=True,
    )
    db.add_all(
        [
            admin_user,
            customer_user,
            customer_user_2,
            worker_user_1,
            worker_user_2,
            worker_user_3,
        ]
    )
    db.flush()

    # --- Profiles ---
    db.add(
        AdminUser(
            user_id=admin_user.id,
            department="Command Center Operations",
            permissions=["all"],
            is_super_admin=True,
        )
    )

    cust1 = Customer(
        user_id=customer_user.id,
        wallet_balance=1250.0,
        default_city="Hyderabad",
        total_bookings=4,
        rating=4.9,
        saved_addresses=[
            {
                "label": "Home",
                "address": "Flat 402, Madhapur Cyber Heights, Hyderabad",
                "lat": 17.4486,
                "lng": 78.3908,
            },
            {
                "label": "Work",
                "address": "HITEC City Mindspace Building 9, Hyderabad",
                "lat": 17.4435,
                "lng": 78.3772,
            },
        ],
    )
    cust2 = Customer(
        user_id=customer_user_2.id,
        wallet_balance=680.0,
        default_city="Hyderabad",
        total_bookings=2,
        rating=4.8,
        saved_addresses=[
            {
                "label": "Home",
                "address": "Gachibowli DLF Cyber City Road, Hyderabad",
                "lat": 17.4401,
                "lng": 78.3489,
            }
        ],
    )
    db.add_all([cust1, cust2])

    worker1 = Worker(
        user_id=worker_user_1.id,
        city="Hyderabad",
        service_categories=["bike", "auto", "car", "food", "quick", "grocery", "parcel", "local_delivery"],
        verification_status="approved",
        verification_note="Demo verified partner — all documents checked.",
        is_online=True,
        is_available=True,
        current_lat=17.4465,
        current_lng=78.3845,
        last_location_at=now,
        rating=4.88,
        total_trips=148,
        completed_today=6,
        acceptance_rate=96.0,
        wallet_balance=2450.0,
        total_earnings=42680.0,
        bank_account_holder="Ravi Kumar",
        bank_account_number="50100999881234",
        bank_ifsc="HDFC0001234",
        upi_id="ravi.workon@upi",
        aadhaar_last4="4821",
        emergency_contact="9123400001",
    )
    worker2 = Worker(
        user_id=worker_user_2.id,
        city="Hyderabad",
        service_categories=["bike", "food", "parcel"],
        verification_status="pending",
        verification_note="Awaiting admin review of Driving License and RC Book.",
        is_online=False,
        is_available=False,
        current_lat=17.4326,
        current_lng=78.4071,
        last_location_at=now - timedelta(hours=2),
        rating=4.5,
        total_trips=0,
        completed_today=0,
        acceptance_rate=100.0,
        wallet_balance=0.0,
        total_earnings=0.0,
        bank_account_holder="Suresh Babu",
        bank_account_number="50100888775678",
        bank_ifsc="SBIN0004321",
        upi_id="suresh.workon@upi",
        aadhaar_last4="9034",
        emergency_contact="9123400002",
    )
    worker3 = Worker(
        user_id=worker_user_3.id,
        city="Hyderabad",
        service_categories=["car", "auto", "grocery", "local_delivery"],
        verification_status="approved",
        verification_note="Demo verified car & delivery partner.",
        is_online=True,
        is_available=True,
        current_lat=17.4399,
        current_lng=78.4983,
        last_location_at=now,
        rating=4.79,
        total_trips=89,
        completed_today=3,
        acceptance_rate=93.5,
        wallet_balance=1820.0,
        total_earnings=29400.0,
        bank_account_holder="Karthik Varma",
        bank_account_number="50100777669012",
        bank_ifsc="ICIC0005678",
        upi_id="karthik.workon@upi",
        aadhaar_last4="3172",
        emergency_contact="9123400003",
    )
    db.add_all([worker1, worker2, worker3])
    db.flush()

    # --- Vehicles & Documents ---
    db.add_all(
        [
            Vehicle(
                worker_id=worker1.id,
                vehicle_type="bike",
                make_model="Honda Activa 6G",
                registration_number="TS09EQ4521",
                color="Matte Axis Grey",
                is_primary=True,
                is_verified=True,
                insurance_expiry="2027-06-30",
            ),
            Vehicle(
                worker_id=worker2.id,
                vehicle_type="bike",
                make_model="TVS Apache RTR 160",
                registration_number="TS07GH8812",
                color="Racing Red",
                is_primary=True,
                is_verified=False,
                insurance_expiry="2027-03-15",
            ),
            Vehicle(
                worker_id=worker3.id,
                vehicle_type="car",
                make_model="Maruti Suzuki Dzire",
                registration_number="TS09FA2209",
                color="Pearl White",
                is_primary=True,
                is_verified=True,
                insurance_expiry="2027-09-20",
            ),
        ]
    )

    db.add_all(
        [
            WorkerDocument(
                worker_id=worker1.id,
                doc_type="aadhaar",
                doc_number_masked="XXXX-XXXX-4821",
                file_path="sandbox://ravi_aadhaar.pdf",
                file_name="ravi_aadhaar_demo.pdf",
                status="approved",
                reviewed_by_user_id=admin_user.id,
                reviewed_at=now - timedelta(days=20),
            ),
            WorkerDocument(
                worker_id=worker1.id,
                doc_type="driving_license",
                doc_number_masked="TS09-XXXX-1284",
                file_path="sandbox://ravi_dl.pdf",
                file_name="ravi_dl_demo.pdf",
                status="approved",
                reviewed_by_user_id=admin_user.id,
                reviewed_at=now - timedelta(days=20),
            ),
            WorkerDocument(
                worker_id=worker2.id,
                doc_type="aadhaar",
                doc_number_masked="XXXX-XXXX-9034",
                file_path="sandbox://suresh_aadhaar.pdf",
                file_name="suresh_aadhaar_demo.pdf",
                status="pending",
            ),
            WorkerDocument(
                worker_id=worker2.id,
                doc_type="driving_license",
                doc_number_masked="TS07-XXXX-5519",
                file_path="sandbox://suresh_dl.pdf",
                file_name="suresh_dl_demo.pdf",
                status="pending",
            ),
            WorkerDocument(
                worker_id=worker2.id,
                doc_type="rc_book",
                doc_number_masked="TS07GH****",
                file_path="sandbox://suresh_rc.pdf",
                file_name="suresh_rc_demo.pdf",
                status="pending",
            ),
        ]
    )

    # --- 8 Services ---
    services_data = [
        ("bike", "Bike Ride", "ride", "Fast & affordable bike taxi across Hyderabad", "bike", 20.0, 6.5, 1.0, 25.0, 15.0, 3),
        ("auto", "Auto Ride", "ride", "Comfortable 3-wheeler auto rides at transparent fares", "auto", 30.0, 9.5, 1.2, 35.0, 15.0, 4),
        ("car", "Car Ride", "ride", "AC hatchback & sedan rides for work and airport drops", "car", 50.0, 13.0, 2.0, 69.0, 18.0, 5),
        ("food", "Food Delivery", "delivery", "Hot meals from top Hyderabad restaurants in 30 mins", "food", 25.0, 6.0, 0.5, 29.0, 15.0, 25),
        ("quick", "Quick Commerce", "delivery", "Instant essentials, snacks & beverages in 10-15 mins", "quick", 19.0, 5.0, 0.5, 19.0, 12.0, 12),
        ("grocery", "Grocery Delivery", "delivery", "Fresh vegetables, dairy & staples delivered home", "grocery", 25.0, 5.5, 0.5, 25.0, 12.0, 20),
        ("parcel", "Parcel Delivery", "delivery", "Send documents, chargers, keys & boxes securely", "parcel", 30.0, 8.0, 1.0, 39.0, 15.0, 8),
        ("local_delivery", "Local Delivery", "delivery", "Hyperlocal shop-to-door errands & pickup/drop", "local_delivery", 35.0, 8.5, 1.0, 45.0, 15.0, 10),
    ]
    for code, name, cat, desc, icon, base, km, mn, min_f, comm, wait in services_data:
        db.add(
            Service(
                code=code,
                name=name,
                category=cat,
                description=desc,
                icon=icon,
                base_fare=base,
                per_km_rate=km,
                per_min_rate=mn,
                min_fare=min_f,
                commission_percent=comm,
                estimated_wait_min=wait,
                is_active=True,
            )
        )

    # --- Popular Hyderabad Locations ---
    locations_data = [
        ("HITEC City", "Madhapur", 17.4435, 78.3772, "Mindspace IT Park", 1.8),
        ("Madhapur", "Madhapur", 17.4486, 78.3908, "Image Hospital Circle", 1.6),
        ("Gachibowli", "Gachibowli", 17.4401, 78.3489, "DLF Cyber City", 1.7),
        ("Jubilee Hills", "Jubilee Hills", 17.4326, 78.4071, "Check Post Metro", 1.5),
        ("Banjara Hills", "Banjara Hills", 17.4156, 78.4347, "Road No 12", 1.4),
        ("Kondapur", "Kondapur", 17.4600, 78.3568, "Kothaguda X Roads", 1.5),
        ("Ameerpet", "Ameerpet", 17.4375, 78.4483, "Metro Interchange", 1.6),
        ("Secunderabad Railway Station", "Secunderabad", 17.4344, 78.5013, "Platform 1 Main Gate", 1.9),
        ("Kukatpally", "Kukatpally", 17.4948, 78.3996, "KPHB Colony", 1.4),
        ("Charminar", "Old City", 17.3616, 78.4747, "Historic Monument", 1.3),
        ("Begumpet", "Begumpet", 17.4447, 78.4664, "Lifestyle Junction", 1.3),
        ("RGIA Airport", "Shamshabad", 17.2403, 78.4294, "Arrivals Gate C", 1.7),
    ]
    for name, area, lat, lng, lm, demand in locations_data:
        db.add(
            Location(name=name, area=area, city="Hyderabad", lat=lat, lng=lng, landmark=lm, demand_score=demand)
        )

    # --- Restaurants & Menu Items ---
    r1 = Restaurant(
        name="Paradise Biryani House (Demo)",
        cuisine="Hyderabadi, Biryani, Kebabs",
        category="Biryani",
        area="Madhapur",
        address="Plot 12, Hitech City Main Rd, Madhapur, Hyderabad",
        lat=17.4472,
        lng=78.3890,
        rating=4.5,
        delivery_time_min=26,
        avg_price_for_two=550.0,
        is_pure_veg=False,
        image_url="/images/rest-paradise.jpg",
        offer_text="FLAT 20% OFF above ₹299",
    )
    r2 = Restaurant(
        name="Chutneys South Spice (Demo)",
        cuisine="South Indian, Tiffins, Pure Veg",
        category="South Indian",
        area="Jubilee Hills",
        address="Road No 36, Jubilee Hills, Hyderabad",
        lat=17.4310,
        lng=78.4095,
        rating=4.6,
        delivery_time_min=22,
        avg_price_for_two=380.0,
        is_pure_veg=True,
        image_url="/images/rest-chutneys.jpg",
        offer_text="Free Filter Coffee on orders ₹249+",
    )
    r3 = Restaurant(
        name="Bawarchi Express (Demo)",
        cuisine="Biryani, North Indian, Chinese",
        category="Biryani",
        area="Gachibowli",
        address="Telecom Nagar, Gachibowli, Hyderabad",
        lat=17.4420,
        lng=78.3520,
        rating=4.3,
        delivery_time_min=29,
        avg_price_for_two=480.0,
        is_pure_veg=False,
        image_url="/images/rest-bawarchi.jpg",
        offer_text="Free Delivery with PARTTIMERS50",
    )
    r4 = Restaurant(
        name="Green Bowl Healthy Kitchen (Demo)",
        cuisine="Salads, Bowls, Pure Veg, Juice",
        category="Healthy",
        area="HITEC City",
        address="Cyber Towers Lane, HITEC City, Hyderabad",
        lat=17.4504,
        lng=78.3808,
        rating=4.7,
        delivery_time_min=19,
        avg_price_for_two=420.0,
        is_pure_veg=True,
        image_url="/images/rest-greenbowl.jpg",
        offer_text="₹75 OFF on first healthy bowl",
    )
    db.add_all([r1, r2, r3, r4])
    db.flush()

    db.add_all(
        [
            MenuItem(restaurant_id=r1.id, name="Hyderabadi Chicken Dum Biryani", description="Slow-cooked aromatic basmati rice with tender spiced chicken", category="Biryani", price=269.0, is_veg=False, is_bestseller=True, rating=4.7, image_url="/images/food-chicken-biryani.jpg"),
            MenuItem(restaurant_id=r1.id, name="Mutton Zafrani Biryani", description="Saffron-infused royal mutton dum biryani with mirchi ka salan", category="Biryani", price=349.0, is_veg=False, is_bestseller=True, rating=4.8, image_url="/images/food-mutton-biryani.jpg"),
            MenuItem(restaurant_id=r1.id, name="Subz Nizami Biryani", description="Mixed vegetables layered with saffron rice & mint raita", category="Biryani", price=219.0, is_veg=True, is_bestseller=False, rating=4.4, image_url="/images/food-veg-biryani.jpg"),
            MenuItem(restaurant_id=r1.id, name="Chicken 65 Starter", description="Crispy deep-fried spicy Hyderabadi chicken bites", category="Starters", price=239.0, is_veg=False, is_bestseller=True, rating=4.6, image_url="/images/food-chicken-65.jpg"),
            MenuItem(restaurant_id=r2.id, name="Ghee Karam Dosa", description="Crisp golden dosa smeared with spicy karam podi & desi ghee", category="Dosa", price=129.0, is_veg=True, is_bestseller=True, rating=4.8, image_url="/images/food-ghee-dosa.jpg"),
            MenuItem(restaurant_id=r2.id, name="Babai Idli (3 pcs)", description="Soft steamed idlis topped with butter and podi", category="Tiffins", price=99.0, is_veg=True, is_bestseller=True, rating=4.7, image_url="/images/food-idli.jpg"),
            MenuItem(restaurant_id=r2.id, name="Paneer Butter Masala & 2 Butter Naan", description="Rich tomato cashew gravy with soft naan", category="Meals", price=229.0, is_veg=True, is_bestseller=False, rating=4.5, image_url="/images/food-paneer-naan.jpg"),
            MenuItem(restaurant_id=r3.id, name="Special Chicken Fry Piece Biryani", description="Spicy fried chicken pieces on fragrant dum rice", category="Biryani", price=259.0, is_veg=False, is_bestseller=True, rating=4.5, image_url="/images/food-fry-biryani.jpg"),
            MenuItem(restaurant_id=r3.id, name="Paneer Biryani", description="Marinated cottage cheese dum biryani", category="Biryani", price=229.0, is_veg=True, is_bestseller=False, rating=4.3, image_url="/images/food-paneer-biryani.jpg"),
            MenuItem(restaurant_id=r4.id, name="Protein Quinoa Burrito Bowl", description="Grilled paneer, black beans, salsa & guacamole", category="Bowls", price=249.0, is_veg=True, is_bestseller=True, rating=4.8, image_url="/images/food-quinoa-bowl.jpg"),
            MenuItem(restaurant_id=r4.id, name="Cold Pressed Mango Glow", description="Fresh seasonal mango & turmeric blend", category="Beverages", price=119.0, is_veg=True, is_bestseller=False, rating=4.6, image_url="/images/food-mango-juice.jpg"),
        ]
    )

    # --- Quick Commerce & Grocery Products ---
    products_data = [
        ("GRO-MILK-01", "Heritage Full Cream Milk", "grocery", "Dairy", "1 L", 64.0, 68.0, 80, True, 12),
        ("GRO-EGG-01", "Farm Fresh Eggs", "grocery", "Dairy", "12 pcs", 88.0, 96.0, 60, False, 12),
        ("GRO-RICE-01", "India Gate Basmati Rice", "grocery", "Staples", "5 kg", 449.0, 520.0, 40, True, 20),
        ("GRO-TOM-01", "Fresh Tomatoes", "grocery", "Vegetables", "1 kg", 36.0, 45.0, 120, True, 15),
        ("GRO-ONI-01", "Red Onions", "grocery", "Vegetables", "1 kg", 42.0, 50.0, 120, True, 15),
        ("GRO-BAN-01", "Robusta Bananas", "grocery", "Fruits", "6 pcs", 39.0, 48.0, 90, True, 15),
        ("GRO-BRD-01", "Whole Wheat Bread", "grocery", "Bakery", "400 g", 45.0, 50.0, 55, True, 12),
        ("QCK-CHP-01", "Lay's Classic Salted Chips", "quick", "Snacks", "90 g", 30.0, 35.0, 100, True, 10),
        ("QCK-COF-01", "Nescafe Iced Coffee Can", "quick", "Beverages", "180 ml", 40.0, 45.0, 70, True, 10),
        ("QCK-CHG-01", "USB-C Fast Charging Cable", "quick", "Electronics", "1 m", 199.0, 399.0, 35, True, 14),
        ("QCK-WAT-01", "Bisleri Mineral Water", "quick", "Beverages", "1 L", 20.0, 20.0, 150, True, 10),
        ("QCK-MED-01", "Band-Aid First Aid Strip Pack", "quick", "Essentials", "20 pcs", 55.0, 65.0, 60, True, 10),
    ]
    for sku, name, store, cat, unit, price, mrp, qty, veg, eta in products_data:
        db.add(
            Product(
                sku=sku,
                name=name,
                store_type=store,
                category=cat,
                unit=unit,
                price=price,
                mrp=mrp,
                stock_qty=qty,
                is_veg=veg,
                delivery_time_min=eta,
                description=f"Demo {store} item — delivered fresh in {eta} mins.",
            )
        )

    # --- Incentives (exact slabs requested) ---
    incentives_data = [
        ("DAILY_5_9", "Starter Streak (5-9 orders)", "daily_slab", 5, 9, 75.0, 1.0, "all", "Complete 5 to 9 orders today to unlock a ₹75 starter bonus."),
        ("DAILY_10", "Silver Milestone (10 orders)", "daily_slab", 10, 14, 200.0, 1.0, "all", "Complete 10 orders today and earn ₹200 bonus."),
        ("DAILY_15", "Gold Milestone (15 orders)", "daily_slab", 15, 19, 350.0, 1.0, "all", "Complete 15 orders today and earn ₹350 bonus."),
        ("DAILY_20", "Platinum Champion (20+ orders)", "daily_slab", 20, None, 500.0, 1.0, "all", "Complete 20 or more orders today and earn ₹500 bonus."),
        ("WKND_FRI", "Friday Peak Multiplier", "weekend_multiplier", 1, None, 0.0, 1.2, "fri", "Earn 1.2x bonus multiplier on all Friday evening deliveries."),
        ("WKND_SAT", "Saturday Super Surge", "weekend_multiplier", 1, None, 0.0, 1.5, "sat", "Earn 1.5x bonus multiplier on all Saturday orders."),
        ("WKND_SUN", "Sunday Super Surge", "weekend_multiplier", 1, None, 0.0, 1.5, "sun", "Earn 1.5x bonus multiplier on all Sunday orders."),
    ]
    for code, title, itype, min_o, max_o, bonus, mult, dow, desc in incentives_data:
        db.add(
            Incentive(
                code=code,
                title=title,
                incentive_type=itype,
                min_orders=min_o,
                max_orders=max_o,
                bonus_amount=bonus,
                multiplier=mult,
                day_of_week=dow,
                description=desc,
                is_active=True,
            )
        )

    # --- Insurance Policies (clearly marked demo/pending) ---
    db.add_all(
        [
            InsurancePolicy(
                policy_number="WO-INS-WRK-1001",
                user_id=worker_user_1.id,
                holder_type="worker",
                provider_name="WorkOn Protect (Demo Sandbox)",
                plan_name="Partner Accident & Health Shield",
                coverage_amount=500000.0,
                premium_amount=0.0,
                status="active_demo",
                valid_from="2026-01-01",
                valid_until="2026-12-31",
                benefits=["Accidental medical cover up to ₹1,00,000", "Disability & life cover up to ₹5,00,000", "24x7 SOS ambulance dispatch"],
            ),
            InsurancePolicy(
                policy_number="WO-INS-WRK-1002",
                user_id=worker_user_2.id,
                holder_type="worker",
                provider_name="WorkOn Protect (Demo Sandbox)",
                plan_name="Partner Accident & Health Shield",
                coverage_amount=500000.0,
                premium_amount=0.0,
                status="pending_verification",
                valid_from="2026-12-01",
                valid_until="2027-11-30",
                benefits=["Activates after worker document verification"],
            ),
            InsurancePolicy(
                policy_number="WO-INS-CUS-2001",
                user_id=customer_user.id,
                holder_type="customer",
                provider_name="WorkOn Protect (Demo Sandbox)",
                plan_name="Ride & Parcel Transit Cover",
                coverage_amount=100000.0,
                premium_amount=0.0,
                status="pending_verification",
                valid_from="2026-01-01",
                valid_until="2026-12-31",
                benefits=["Per-ride passenger cover up to ₹1,00,000", "Lost/damaged parcel cover up to ₹5,000"],
            ),
        ]
    )

    # --- Sample Bookings ---
    b1 = Booking(
        booking_code="WO-2026-1001",
        customer_id=cust1.id,
        worker_id=worker1.id,
        service_type="bike",
        status="completed",
        pickup_address="Madhapur Cyber Heights, Hyderabad",
        pickup_lat=17.4486,
        pickup_lng=78.3908,
        drop_address="HITEC City Mindspace, Hyderabad",
        drop_lat=17.4435,
        drop_lng=78.3772,
        distance_km=2.6,
        estimated_duration_min=11,
        base_fare=20.0,
        delivery_fee=27.9,
        total_fare=48.0,
        worker_payout=40.8,
        platform_commission=7.2,
        payment_method="upi",
        payment_status="paid",
        completion_otp="4821",
        otp_verified=True,
        created_at=now - timedelta(hours=5),
        accepted_at=now - timedelta(hours=4, minutes=58),
        completed_at=now - timedelta(hours=4, minutes=42),
    )
    b2 = Booking(
        booking_code="WO-2026-1002",
        customer_id=cust1.id,
        worker_id=worker1.id,
        service_type="food",
        status="completed",
        pickup_address="Paradise Biryani House, Madhapur",
        pickup_lat=17.4472,
        pickup_lng=78.3890,
        drop_address="Madhapur Cyber Heights, Hyderabad",
        drop_lat=17.4486,
        drop_lng=78.3908,
        distance_km=1.4,
        estimated_duration_min=22,
        base_fare=25.0,
        items_total=269.0,
        delivery_fee=34.0,
        total_fare=303.0,
        worker_payout=45.0,
        platform_commission=14.0,
        payment_method="upi",
        payment_status="paid",
        completion_otp="7392",
        otp_verified=True,
        restaurant_id=r1.id,
        items_summary=[{"name": "Hyderabadi Chicken Dum Biryani", "qty": 1, "price": 269.0}],
        created_at=now - timedelta(days=1, hours=3),
        accepted_at=now - timedelta(days=1, hours=2, minutes=57),
        completed_at=now - timedelta(days=1, hours=2, minutes=35),
    )
    b3 = Booking(
        booking_code="WO-2026-1003",
        customer_id=cust2.id,
        worker_id=worker3.id,
        service_type="car",
        status="in_transit",
        pickup_address="Gachibowli DLF Cyber City, Hyderabad",
        pickup_lat=17.4401,
        pickup_lng=78.3489,
        drop_address="Secunderabad Railway Station, Hyderabad",
        drop_lat=17.4344,
        drop_lng=78.5013,
        distance_km=17.8,
        estimated_duration_min=42,
        base_fare=50.0,
        delivery_fee=265.0,
        total_fare=315.0,
        worker_payout=258.3,
        platform_commission=56.7,
        payment_method="card",
        payment_status="paid",
        completion_otp="6154",
        otp_verified=False,
        created_at=now - timedelta(minutes=25),
        accepted_at=now - timedelta(minutes=23),
    )
    db.add_all([b1, b2, b3])
    db.flush()

    db.add_all(
        [
            BookingStatusHistory(booking_id=b1.id, status="pending", actor_role="customer", actor_user_id=customer_user.id, note="Booking created"),
            BookingStatusHistory(booking_id=b1.id, status="accepted", actor_role="worker", actor_user_id=worker_user_1.id, note="Partner accepted offer"),
            BookingStatusHistory(booking_id=b1.id, status="completed", actor_role="worker", actor_user_id=worker_user_1.id, note="Completed with OTP verification"),
            BookingStatusHistory(booking_id=b3.id, status="in_transit", actor_role="worker", actor_user_id=worker_user_3.id, note="Ride in progress toward Secunderabad"),
        ]
    )

    # --- Payments & Earnings ---
    db.add_all(
        [
            Payment(booking_id=b1.id, user_id=customer_user.id, amount=48.0, method="upi", payment_type="booking", status="paid", gateway="razorpay_sandbox", gateway_order_id="order_demo_1001", gateway_payment_id="pay_demo_1001"),
            Payment(booking_id=b2.id, user_id=customer_user.id, amount=303.0, method="upi", payment_type="booking", status="paid", gateway="razorpay_sandbox", gateway_order_id="order_demo_1002", gateway_payment_id="pay_demo_1002"),
            Payment(booking_id=b3.id, user_id=customer_user_2.id, amount=315.0, method="card", payment_type="booking", status="paid", gateway="razorpay_sandbox", gateway_order_id="order_demo_1003", gateway_payment_id="pay_demo_1003"),
            WorkerEarning(worker_id=worker1.id, booking_id=b1.id, earning_type="trip", gross_amount=48.0, commission_deducted=7.2, net_amount=40.8, description="Bike ride WO-2026-1001"),
            WorkerEarning(worker_id=worker1.id, booking_id=b2.id, earning_type="trip", gross_amount=59.0, commission_deducted=14.0, net_amount=45.0, description="Food delivery WO-2026-1002"),
            WorkerEarning(worker_id=worker1.id, earning_type="incentive", gross_amount=75.0, commission_deducted=0.0, net_amount=75.0, description="Starter Streak (5-9 orders)"),
        ]
    )

    # --- Reviews & Complaints ---
    db.add_all(
        [
            Review(booking_id=b1.id, reviewer_user_id=customer_user.id, target_user_id=worker_user_1.id, target_type="worker", rating=5, comment="Very punctual and smooth bike ride!"),
            Review(booking_id=b2.id, reviewer_user_id=customer_user.id, target_user_id=worker_user_1.id, target_type="worker", rating=5, comment="Biryani arrived piping hot in 22 mins."),
            Complaint(ticket_code="CMP-2026-101", user_id=customer_user.id, user_role="customer", booking_id=b2.id, category="service", subject="Extra raita packet missing", description="The biryani tasted great but one extra raita packet was missing.", priority="low", status="open"),
            Complaint(ticket_code="CMP-2026-102", user_id=worker_user_1.id, user_role="worker", category="payment", subject="Weekend bonus query", description="Please confirm when Sunday 1.5x multiplier payout reflects in wallet.", priority="medium", status="in_progress"),
        ]
    )

    # --- Notifications ---
    db.add_all(
        [
            Notification(user_id=customer_user.id, title="Welcome to WorkOn AI", message="Try our AI assistant in English, Telugu, or Hindi to book rides and order food!", category="system"),
            Notification(user_id=worker_user_1.id, title="4 Orders to ₹200 Bonus!", message="You completed 6 orders today. Complete 4 more to unlock your ₹200 Silver Milestone bonus.", category="incentive"),
            Notification(user_id=admin_user.id, title="Pending Partner Verification", message="Suresh Babu (TS07GH8812) uploaded Aadhaar, DL & RC documents for review.", category="system"),
        ]
    )

    # --- Platform Settings & AI Settings ---
    db.add_all(
        [
            PlatformSetting(key="platform_name", value="WorkOn AI", description="Display name of the platform"),
            PlatformSetting(key="default_commission_percent", value="15", description="Default platform commission percentage"),
            PlatformSetting(key="support_phone", value="+91-40-4000-1234", description="24x7 support helpline (demo)"),
            PlatformSetting(key="support_email", value="support@workon.ai", description="Support contact email"),
            PlatformSetting(key="maintenance_mode", value="false", description="Toggle platform maintenance mode"),
            PlatformSetting(key="booking_offer_timeout_sec", value="30", description="Seconds before an unaccepted worker offer expires"),
            AISetting(
                key="default",
                gemini_enabled=True,
                openai_enabled=True,
                default_provider="gemini",
                fallback_provider="openai",
                gemini_model="gemini-2.0-flash",
                openai_model="gpt-4o-mini",
                rate_limit_per_min=30,
                supported_languages=["en", "te", "hi"],
                allow_sandbox_fallback=True,
            ),
            AIUsageLog(
                user_id=customer_user.id,
                role="customer",
                provider="sandbox",
                model="workon-local-sandbox-v1",
                endpoint="customer/chat",
                language="te",
                intent="food_search",
                prompt_tokens=64,
                completion_tokens=92,
                total_tokens=156,
                estimated_cost_usd=0.0,
                latency_ms=42,
                status="ok",
            ),
        ]
    )

    db.commit()
