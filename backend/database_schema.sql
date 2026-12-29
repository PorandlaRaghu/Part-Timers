-- WorkOn AI Normalized PostgreSQL Schema (27 Core Tables + 2 AI Tables)
-- Use this script to initialize a PostgreSQL database in production.
-- For local development/testing, SQLAlchemy auto-creates tables in SQLite.

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'worker', 'admin')),
    avatar_url VARCHAR(500),
    preferred_language VARCHAR(10) DEFAULT 'en',
    is_active BOOLEAN DEFAULT TRUE,
    is_phone_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_balance NUMERIC(12,2) DEFAULT 0.00,
    saved_addresses JSONB DEFAULT '[]'::jsonb,
    default_city VARCHAR(80) DEFAULT 'Hyderabad',
    total_bookings INTEGER DEFAULT 0,
    rating NUMERIC(3,2) DEFAULT 5.00,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workers (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city VARCHAR(80) DEFAULT 'Hyderabad',
    service_categories JSONB DEFAULT '["bike","food","quick","parcel"]'::jsonb,
    verification_status VARCHAR(30) DEFAULT 'pending',
    verification_note TEXT,
    is_online BOOLEAN DEFAULT FALSE,
    is_available BOOLEAN DEFAULT TRUE,
    current_lat DOUBLE PRECISION,
    current_lng DOUBLE PRECISION,
    last_location_at TIMESTAMPTZ,
    rating NUMERIC(3,2) DEFAULT 4.80,
    total_trips INTEGER DEFAULT 0,
    completed_today INTEGER DEFAULT 0,
    acceptance_rate NUMERIC(5,2) DEFAULT 100.00,
    wallet_balance NUMERIC(12,2) DEFAULT 0.00,
    total_earnings NUMERIC(12,2) DEFAULT 0.00,
    bank_account_holder VARCHAR(120),
    bank_account_number VARCHAR(64),
    bank_ifsc VARCHAR(20),
    upi_id VARCHAR(100),
    aadhaar_last4 VARCHAR(4),
    emergency_contact VARCHAR(20),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_documents (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    doc_type VARCHAR(40) NOT NULL,
    doc_number_masked VARCHAR(40),
    file_path VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    reviewer_note TEXT,
    reviewed_by_user_id INTEGER REFERENCES users(id),
    uploaded_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS vehicles (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    vehicle_type VARCHAR(20) NOT NULL,
    make_model VARCHAR(120) NOT NULL,
    registration_number VARCHAR(32) UNIQUE NOT NULL,
    color VARCHAR(40),
    is_primary BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT FALSE,
    insurance_expiry VARCHAR(30),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS services (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) UNIQUE NOT NULL,
    name VARCHAR(80) NOT NULL,
    category VARCHAR(30) NOT NULL,
    description TEXT DEFAULT '',
    icon VARCHAR(40) DEFAULT 'bike',
    base_fare NUMERIC(10,2) NOT NULL DEFAULT 25.00,
    per_km_rate NUMERIC(10,2) NOT NULL DEFAULT 8.00,
    per_min_rate NUMERIC(10,2) NOT NULL DEFAULT 1.00,
    min_fare NUMERIC(10,2) NOT NULL DEFAULT 29.00,
    commission_percent NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    estimated_wait_min INTEGER DEFAULT 4,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restaurants (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    cuisine VARCHAR(120) NOT NULL,
    category VARCHAR(60) DEFAULT 'Biryani',
    area VARCHAR(80) DEFAULT 'Madhapur',
    city VARCHAR(80) DEFAULT 'Hyderabad',
    address VARCHAR(300) NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    rating NUMERIC(3,2) DEFAULT 4.30,
    delivery_time_min INTEGER DEFAULT 28,
    avg_price_for_two NUMERIC(10,2) DEFAULT 450.00,
    is_pure_veg BOOLEAN DEFAULT FALSE,
    is_open BOOLEAN DEFAULT TRUE,
    image_url VARCHAR(500),
    offer_text VARCHAR(120),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    booking_code VARCHAR(30) UNIQUE NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    worker_id INTEGER REFERENCES workers(id),
    offered_worker_id INTEGER REFERENCES workers(id),
    offer_expires_at TIMESTAMPTZ,
    rejected_worker_ids JSONB DEFAULT '[]'::jsonb,
    service_type VARCHAR(30) NOT NULL,
    status VARCHAR(30) DEFAULT 'pending',
    pickup_address VARCHAR(300) NOT NULL,
    pickup_lat DOUBLE PRECISION NOT NULL,
    pickup_lng DOUBLE PRECISION NOT NULL,
    drop_address VARCHAR(300) NOT NULL,
    drop_lat DOUBLE PRECISION NOT NULL,
    drop_lng DOUBLE PRECISION NOT NULL,
    distance_km NUMERIC(10,2) DEFAULT 0.00,
    estimated_duration_min INTEGER DEFAULT 15,
    base_fare NUMERIC(10,2) DEFAULT 0.00,
    items_total NUMERIC(10,2) DEFAULT 0.00,
    delivery_fee NUMERIC(10,2) DEFAULT 0.00,
    discount_amount NUMERIC(10,2) DEFAULT 0.00,
    total_fare NUMERIC(10,2) DEFAULT 0.00,
    worker_payout NUMERIC(10,2) DEFAULT 0.00,
    platform_commission NUMERIC(10,2) DEFAULT 0.00,
    payment_method VARCHAR(20) DEFAULT 'upi',
    payment_status VARCHAR(20) DEFAULT 'pending',
    completion_otp VARCHAR(6) NOT NULL,
    otp_verified BOOLEAN DEFAULT FALSE,
    items_summary JSONB DEFAULT '[]'::jsonb,
    restaurant_id INTEGER REFERENCES restaurants(id),
    coupon_code VARCHAR(30),
    notes TEXT,
    cancellation_reason TEXT,
    cancelled_by VARCHAR(20),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_status_history (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL,
    actor_role VARCHAR(20) NOT NULL,
    actor_user_id INTEGER REFERENCES users(id),
    note TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    area VARCHAR(80) NOT NULL,
    city VARCHAR(80) DEFAULT 'Hyderabad',
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    landmark VARCHAR(200),
    demand_score NUMERIC(4,2) DEFAULT 1.00,
    is_popular BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS live_tracking (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    heading DOUBLE PRECISION DEFAULT 0,
    speed_kmph DOUBLE PRECISION DEFAULT 0,
    recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu_items (
    id SERIAL PRIMARY KEY,
    restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    description TEXT DEFAULT '',
    category VARCHAR(60) DEFAULT 'Main Course',
    price NUMERIC(10,2) NOT NULL,
    is_veg BOOLEAN DEFAULT FALSE,
    is_bestseller BOOLEAN DEFAULT FALSE,
    is_available BOOLEAN DEFAULT TRUE,
    rating NUMERIC(3,2) DEFAULT 4.40,
    image_url VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    store_type VARCHAR(30) DEFAULT 'grocery',
    category VARCHAR(60) NOT NULL,
    unit VARCHAR(40) DEFAULT '1 pc',
    price NUMERIC(10,2) NOT NULL,
    mrp NUMERIC(10,2) NOT NULL,
    stock_qty INTEGER DEFAULT 50,
    is_veg BOOLEAN DEFAULT TRUE,
    is_available BOOLEAN DEFAULT TRUE,
    delivery_time_min INTEGER DEFAULT 12,
    image_url VARCHAR(500),
    description TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shopping_carts (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER UNIQUE NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    restaurant_id INTEGER REFERENCES restaurants(id),
    cart_type VARCHAR(20) DEFAULT 'food',
    coupon_code VARCHAR(30),
    discount_amount NUMERIC(10,2) DEFAULT 0.00,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
    id SERIAL PRIMARY KEY,
    cart_id INTEGER NOT NULL REFERENCES shopping_carts(id) ON DELETE CASCADE,
    item_type VARCHAR(20) NOT NULL,
    menu_item_id INTEGER REFERENCES menu_items(id),
    product_id INTEGER REFERENCES products(id),
    name VARCHAR(150) NOT NULL,
    unit_price NUMERIC(10,2) NOT NULL,
    quantity INTEGER DEFAULT 1,
    image_url VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER REFERENCES bookings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    amount NUMERIC(12,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'INR',
    method VARCHAR(20) DEFAULT 'upi',
    payment_type VARCHAR(30) DEFAULT 'booking',
    status VARCHAR(20) DEFAULT 'pending',
    gateway VARCHAR(30) DEFAULT 'razorpay_sandbox',
    gateway_order_id VARCHAR(120),
    gateway_payment_id VARCHAR(120),
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_earnings (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    booking_id INTEGER REFERENCES bookings(id),
    earning_type VARCHAR(30) DEFAULT 'trip',
    gross_amount NUMERIC(12,2) NOT NULL,
    commission_deducted NUMERIC(12,2) DEFAULT 0.00,
    net_amount NUMERIC(12,2) NOT NULL,
    description VARCHAR(255) DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incentives (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) UNIQUE NOT NULL,
    title VARCHAR(120) NOT NULL,
    incentive_type VARCHAR(30) NOT NULL,
    min_orders INTEGER DEFAULT 0,
    max_orders INTEGER,
    bonus_amount NUMERIC(10,2) DEFAULT 0.00,
    multiplier NUMERIC(4,2) DEFAULT 1.00,
    day_of_week VARCHAR(20),
    description TEXT DEFAULT '',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incentive_transactions (
    id SERIAL PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    incentive_id INTEGER NOT NULL REFERENCES incentives(id),
    period_date VARCHAR(20) NOT NULL,
    orders_count INTEGER DEFAULT 0,
    amount_awarded NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'credited',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (worker_id, incentive_id, period_date)
);

CREATE TABLE IF NOT EXISTS insurance_policies (
    id SERIAL PRIMARY KEY,
    policy_number VARCHAR(60) UNIQUE NOT NULL,
    user_id INTEGER REFERENCES users(id),
    holder_type VARCHAR(20) DEFAULT 'worker',
    provider_name VARCHAR(120) DEFAULT 'WorkOn Protect (Sandbox Partner)',
    plan_name VARCHAR(120) NOT NULL,
    coverage_amount NUMERIC(12,2) DEFAULT 500000.00,
    premium_amount NUMERIC(10,2) DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'pending_verification',
    valid_from VARCHAR(30),
    valid_until VARCHAR(30),
    benefits JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_claims (
    id SERIAL PRIMARY KEY,
    claim_code VARCHAR(40) UNIQUE NOT NULL,
    policy_id INTEGER NOT NULL REFERENCES insurance_policies(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    booking_id INTEGER REFERENCES bookings(id),
    claim_type VARCHAR(40) NOT NULL,
    description TEXT NOT NULL,
    claimed_amount NUMERIC(12,2) DEFAULT 0.00,
    approved_amount NUMERIC(12,2) DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'submitted',
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS accident_reports (
    id SERIAL PRIMARY KEY,
    report_code VARCHAR(40) UNIQUE NOT NULL,
    reporter_user_id INTEGER NOT NULL REFERENCES users(id),
    reporter_role VARCHAR(20) NOT NULL,
    booking_id INTEGER REFERENCES bookings(id),
    severity VARCHAR(20) DEFAULT 'medium',
    location_text VARCHAR(300) NOT NULL,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    description TEXT NOT NULL,
    photo_path VARCHAR(500),
    sos_triggered BOOLEAN DEFAULT TRUE,
    ambulance_needed BOOLEAN DEFAULT FALSE,
    police_notified BOOLEAN DEFAULT FALSE,
    status VARCHAR(30) DEFAULT 'open',
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(40) DEFAULT 'info',
    meta JSONB DEFAULT '{}'::jsonb,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    reviewer_user_id INTEGER NOT NULL REFERENCES users(id),
    target_user_id INTEGER REFERENCES users(id),
    target_type VARCHAR(20) DEFAULT 'worker',
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
    id SERIAL PRIMARY KEY,
    ticket_code VARCHAR(40) UNIQUE NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    user_role VARCHAR(20) NOT NULL,
    booking_id INTEGER REFERENCES bookings(id),
    category VARCHAR(50) DEFAULT 'service',
    subject VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(20) DEFAULT 'medium',
    status VARCHAR(20) DEFAULT 'open',
    resolution_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_users (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department VARCHAR(80) DEFAULT 'Operations',
    permissions JSONB DEFAULT '["all"]'::jsonb,
    is_super_admin BOOLEAN DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT NOT NULL,
    description VARCHAR(255) DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    gemini_enabled BOOLEAN DEFAULT TRUE,
    openai_enabled BOOLEAN DEFAULT TRUE,
    default_provider VARCHAR(20) DEFAULT 'gemini',
    fallback_provider VARCHAR(20) DEFAULT 'openai',
    gemini_model VARCHAR(60) DEFAULT 'gemini-2.0-flash',
    openai_model VARCHAR(60) DEFAULT 'gpt-4o-mini',
    rate_limit_per_min INTEGER DEFAULT 30,
    supported_languages JSONB DEFAULT '["en","te","hi"]'::jsonb,
    allow_sandbox_fallback BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    role VARCHAR(20) DEFAULT 'customer',
    provider VARCHAR(30) NOT NULL,
    model VARCHAR(60) DEFAULT 'sandbox',
    endpoint VARCHAR(80) DEFAULT 'chat',
    language VARCHAR(20) DEFAULT 'en',
    intent VARCHAR(60),
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    total_tokens INTEGER DEFAULT 0,
    estimated_cost_usd DOUBLE PRECISION DEFAULT 0,
    latency_ms INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'ok',
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_bookings_status_service ON bookings(status, service_type);
CREATE INDEX IF NOT EXISTS ix_workers_online_status ON workers(is_online, verification_status);
CREATE INDEX IF NOT EXISTS ix_ai_usage_logs_created_at ON ai_usage_logs(created_at);
