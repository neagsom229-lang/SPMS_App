--
-- PostgreSQL database dump
--


-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: sync_product_stock(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_product_stock() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  UPDATE tbl_products SET stock = NEW.qtyavailable WHERE id = NEW.productid;
  RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: khqr_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.khqr_sessions (
    tenant_id integer,
    order_id character varying(255),
    amount numeric(10,2) NOT NULL,
    currency character varying(10) DEFAULT 'USD'::character varying,
    status character varying(50) DEFAULT 'PENDING'::character varying,
    confirmed_by integer,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    id integer NOT NULL,
    user_id integer,
    plan character varying(100),
    period_months integer DEFAULT 1,
    expected_amount numeric(10,2),
    md5 character varying(255),
    bakong_hash character varying(255),
    qr_string text,
    paid_at timestamp without time zone,
    verified_by character varying(100),
    raw_response jsonb
);


--
-- Name: khqr_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.khqr_sessions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: khqr_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.khqr_sessions_id_seq OWNED BY public.khqr_sessions.id;


--
-- Name: khqr_webhook_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.khqr_webhook_events (
    event_id character varying(255) NOT NULL,
    processed_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    filename character varying(255) NOT NULL,
    executed_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    checksum text
);


--
-- Name: store_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_settings (
    id integer NOT NULL,
    tenant_id integer,
    slug character varying(100) NOT NULL,
    store_name character varying(255) NOT NULL,
    logo_url text,
    phone character varying(50),
    address text,
    currency character varying(10) DEFAULT 'USD'::character varying,
    exchange_rate numeric(10,4) DEFAULT 4000.0000,
    is_open boolean DEFAULT true,
    accepts_online_orders boolean DEFAULT true,
    delivery_enabled boolean DEFAULT true,
    pickup_enabled boolean DEFAULT true,
    opening_hours jsonb DEFAULT '{}'::jsonb,
    tax_rate numeric(5,2) DEFAULT 0.00,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: store_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.store_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: store_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.store_settings_id_seq OWNED BY public.store_settings.id;


--
-- Name: tbl_activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_activity_logs (
    id integer NOT NULL,
    user_id integer,
    action character varying(255) NOT NULL,
    target_table character varying(100),
    target_id integer,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    details text
);


--
-- Name: tbl_activity_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_activity_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_activity_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_activity_logs_id_seq OWNED BY public.tbl_activity_logs.id;


--
-- Name: tbl_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_categories (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_categories_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_categories_id_seq OWNED BY public.tbl_categories.id;


--
-- Name: tbl_customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_customers (
    id integer NOT NULL,
    cus_id character varying(50) NOT NULL,
    name character varying(255) NOT NULL,
    email character varying(255),
    phone character varying(50),
    address text,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    status character varying(20) DEFAULT 'Active'::character varying
);


--
-- Name: tbl_customers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_customers_id_seq OWNED BY public.tbl_customers.id;


--
-- Name: tbl_held_sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_held_sales (
    id integer NOT NULL,
    tenant_id integer,
    user_id integer,
    customer_id integer,
    cart_json jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_held_sales_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_held_sales_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_held_sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_held_sales_id_seq OWNED BY public.tbl_held_sales.id;


--
-- Name: tbl_order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_order_items (
    id integer NOT NULL,
    order_id integer,
    product_id integer,
    qty integer NOT NULL,
    unit_price numeric(10,2) NOT NULL,
    subtotal numeric(10,2) NOT NULL,
    tenant_id integer,
    buy_price numeric(12,2) DEFAULT 0,
    refunded_qty integer DEFAULT 0,
    refunded_amount numeric(10,2) DEFAULT 0
);


--
-- Name: tbl_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_order_items_id_seq OWNED BY public.tbl_order_items.id;


--
-- Name: tbl_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_orders (
    id integer NOT NULL,
    or_id integer NOT NULL,
    order_no character varying(100) NOT NULL,
    customer_id integer,
    user_id integer,
    total numeric(10,2) NOT NULL,
    discount numeric(10,2) DEFAULT 0,
    payment_method character varying(50),
    status character varying(50) DEFAULT 'Completed'::character varying,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    idempotency_key character varying(100),
    order_date timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    source character varying(20) DEFAULT 'POS'::character varying,
    customer_name character varying(255),
    customer_phone character varying(50),
    delivery_type character varying(20) DEFAULT 'pickup'::character varying,
    delivery_address text,
    notes text,
    tracking_code character varying(100),
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    voided_at timestamp without time zone,
    voided_by integer,
    void_reason text
);


--
-- Name: tbl_orders_details; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_orders_details (
    id integer NOT NULL,
    order_id integer,
    product_id integer,
    qty_order integer DEFAULT 1 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    buy_price numeric(12,2) DEFAULT 0,
    discount numeric(12,2) DEFAULT 0,
    subtotal numeric(12,2) DEFAULT 0 NOT NULL,
    refunded_qty integer DEFAULT 0,
    refunded_amount numeric(12,2) DEFAULT 0,
    tenant_id integer
);


--
-- Name: tbl_orders_details_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_orders_details_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_orders_details_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_orders_details_id_seq OWNED BY public.tbl_orders_details.id;


--
-- Name: tbl_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_orders_id_seq OWNED BY public.tbl_orders.id;


--
-- Name: tbl_orders_or_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_orders_or_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_orders_or_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_orders_or_id_seq OWNED BY public.tbl_orders.or_id;


--
-- Name: tbl_payment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_payment (
    id integer NOT NULL,
    order_id integer,
    tenant_id integer,
    amount numeric(10,2) NOT NULL,
    payment_method character varying(50) NOT NULL,
    status character varying(50) DEFAULT 'COMPLETED'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_payment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_payment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_payment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_payment_id_seq OWNED BY public.tbl_payment.id;


--
-- Name: tbl_payment_method; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_payment_method (
    id integer NOT NULL,
    tenant_id integer,
    name character varying(100) NOT NULL,
    name_kh character varying(100),
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_payment_method_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_payment_method_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_payment_method_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_payment_method_id_seq OWNED BY public.tbl_payment_method.id;


--
-- Name: tbl_product_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_product_images (
    id bigint NOT NULL,
    tenant_id integer NOT NULL,
    product_id integer NOT NULL,
    url text NOT NULL,
    thumbnail_url text,
    sort_order integer DEFAULT 0 NOT NULL,
    width integer,
    height integer,
    size integer,
    mimetype character varying(100),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tbl_product_images_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_product_images_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_product_images_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_product_images_id_seq OWNED BY public.tbl_product_images.id;


--
-- Name: tbl_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_products (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    name_kh character varying(255),
    category_id integer,
    price numeric(10,2) NOT NULL,
    cost numeric(10,2),
    stock integer DEFAULT 0,
    barcode character varying(100),
    image_url text,
    status character varying(50) DEFAULT 'Active'::character varying,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_published boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    description_en text,
    description_kh text,
    qty_alert integer DEFAULT 5,
    supplier_id integer,
    brand character varying(100),
    model character varying(100),
    thumbnail_url text
);


--
-- Name: tbl_products_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_products_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_products_id_seq OWNED BY public.tbl_products.id;


--
-- Name: tbl_service_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_service_requests (
    serviceid integer NOT NULL,
    tenant_id integer,
    customerid integer,
    productid integer,
    serialnumber character varying(100),
    issuedescription text,
    servicetype character varying(50) DEFAULT 'Repair'::character varying,
    status character varying(50) DEFAULT 'Pending'::character varying,
    receiveddate date,
    notes text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_service_requests_serviceid_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_service_requests_serviceid_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_service_requests_serviceid_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_service_requests_serviceid_seq OWNED BY public.tbl_service_requests.serviceid;


--
-- Name: tbl_stock; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_stock (
    id integer NOT NULL,
    productid integer,
    qtyinstock integer DEFAULT 0,
    qtyavailable integer DEFAULT 0,
    tenant_id integer,
    qtyreserved integer DEFAULT 0,
    minstocklevel integer DEFAULT 5,
    CONSTRAINT chk_stock_non_negative CHECK (((qtyavailable >= 0) AND (qtyinstock >= 0)))
);


--
-- Name: tbl_stock_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_stock_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_stock_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_stock_id_seq OWNED BY public.tbl_stock.id;


--
-- Name: tbl_stock_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_stock_log (
    id integer NOT NULL,
    product_id integer,
    tenant_id integer,
    change_qty integer NOT NULL,
    transaction_type character varying(50),
    reference_type character varying(50),
    reference_id integer,
    user_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    type character varying(50),
    notes text
);


--
-- Name: tbl_stock_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_stock_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_stock_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_stock_log_id_seq OWNED BY public.tbl_stock_log.id;


--
-- Name: tbl_suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_suppliers (
    id integer NOT NULL,
    sup_name character varying(255) NOT NULL,
    contact_person character varying(255),
    phone character varying(50),
    email character varying(255),
    address text,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    status character varying(20) DEFAULT 'Active'::character varying
);


--
-- Name: tbl_suppliers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_suppliers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_suppliers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_suppliers_id_seq OWNED BY public.tbl_suppliers.id;


--
-- Name: tbl_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_users (
    userid integer NOT NULL,
    username character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    password character varying(255) NOT NULL,
    fullname character varying(255),
    role character varying(50) DEFAULT 'Admin'::character varying,
    role_name character varying(50),
    status character varying(50) DEFAULT 'ACTIVE'::character varying,
    is_super_admin boolean DEFAULT false,
    tenant_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    must_change_password boolean DEFAULT false,
    token_version integer DEFAULT 1,
    phone character varying(50),
    phone_verified boolean DEFAULT false NOT NULL,
    otp_hash text,
    otp_expires_at timestamp with time zone,
    otp_attempts integer DEFAULT 0 NOT NULL,
    otp_last_sent_at timestamp with time zone,
    totp_secret text,
    totp_enabled boolean DEFAULT false NOT NULL,
    totp_enrolled_at timestamp with time zone
);


--
-- Name: tbl_users_userid_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_users_userid_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_users_userid_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_users_userid_seq OWNED BY public.tbl_users.userid;


--
-- Name: tbl_warranty; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tbl_warranty (
    warrantyid integer NOT NULL,
    tenant_id integer,
    customerid integer,
    productid integer,
    serialnumber character varying(100),
    warrantyperiod integer DEFAULT 12,
    warrantystartdate date,
    warrantyenddate date,
    status character varying(50) DEFAULT 'Active'::character varying,
    notes text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: tbl_warranty_warrantyid_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tbl_warranty_warrantyid_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tbl_warranty_warrantyid_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tbl_warranty_warrantyid_seq OWNED BY public.tbl_warranty.warrantyid;


--
-- Name: tenant_order_counters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant_order_counters (
    tenant_id integer NOT NULL,
    last_seq integer DEFAULT 0
);


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenants (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    subdomain character varying(100) NOT NULL,
    status character varying(50) DEFAULT 'ACTIVE'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    plan character varying(50) DEFAULT 'FREE'::character varying,
    plan_expires_at timestamp without time zone,
    email character varying(255),
    phone character varying(100),
    address text,
    settings jsonb DEFAULT '{"theme": "light"}'::jsonb,
    updated_at timestamp without time zone
);


--
-- Name: tenants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tenants_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tenants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tenants_id_seq OWNED BY public.tenants.id;


--
-- Name: khqr_sessions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_sessions ALTER COLUMN id SET DEFAULT nextval('public.khqr_sessions_id_seq'::regclass);


--
-- Name: store_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_settings ALTER COLUMN id SET DEFAULT nextval('public.store_settings_id_seq'::regclass);


--
-- Name: tbl_activity_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_activity_logs ALTER COLUMN id SET DEFAULT nextval('public.tbl_activity_logs_id_seq'::regclass);


--
-- Name: tbl_categories id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_categories ALTER COLUMN id SET DEFAULT nextval('public.tbl_categories_id_seq'::regclass);


--
-- Name: tbl_customers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_customers ALTER COLUMN id SET DEFAULT nextval('public.tbl_customers_id_seq'::regclass);


--
-- Name: tbl_held_sales id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_held_sales ALTER COLUMN id SET DEFAULT nextval('public.tbl_held_sales_id_seq'::regclass);


--
-- Name: tbl_order_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_order_items ALTER COLUMN id SET DEFAULT nextval('public.tbl_order_items_id_seq'::regclass);


--
-- Name: tbl_orders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders ALTER COLUMN id SET DEFAULT nextval('public.tbl_orders_id_seq'::regclass);


--
-- Name: tbl_orders or_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders ALTER COLUMN or_id SET DEFAULT nextval('public.tbl_orders_or_id_seq'::regclass);


--
-- Name: tbl_orders_details id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders_details ALTER COLUMN id SET DEFAULT nextval('public.tbl_orders_details_id_seq'::regclass);


--
-- Name: tbl_payment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment ALTER COLUMN id SET DEFAULT nextval('public.tbl_payment_id_seq'::regclass);


--
-- Name: tbl_payment_method id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment_method ALTER COLUMN id SET DEFAULT nextval('public.tbl_payment_method_id_seq'::regclass);


--
-- Name: tbl_product_images id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_product_images ALTER COLUMN id SET DEFAULT nextval('public.tbl_product_images_id_seq'::regclass);


--
-- Name: tbl_products id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_products ALTER COLUMN id SET DEFAULT nextval('public.tbl_products_id_seq'::regclass);


--
-- Name: tbl_service_requests serviceid; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_service_requests ALTER COLUMN serviceid SET DEFAULT nextval('public.tbl_service_requests_serviceid_seq'::regclass);


--
-- Name: tbl_stock id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock ALTER COLUMN id SET DEFAULT nextval('public.tbl_stock_id_seq'::regclass);


--
-- Name: tbl_stock_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock_log ALTER COLUMN id SET DEFAULT nextval('public.tbl_stock_log_id_seq'::regclass);


--
-- Name: tbl_suppliers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_suppliers ALTER COLUMN id SET DEFAULT nextval('public.tbl_suppliers_id_seq'::regclass);


--
-- Name: tbl_users userid; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_users ALTER COLUMN userid SET DEFAULT nextval('public.tbl_users_userid_seq'::regclass);


--
-- Name: tbl_warranty warrantyid; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_warranty ALTER COLUMN warrantyid SET DEFAULT nextval('public.tbl_warranty_warrantyid_seq'::regclass);


--
-- Name: tenants id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants ALTER COLUMN id SET DEFAULT nextval('public.tenants_id_seq'::regclass);


--
-- Name: khqr_sessions chk_khqr_sessions_status; Type: CHECK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE public.khqr_sessions
    ADD CONSTRAINT chk_khqr_sessions_status CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PAID'::character varying, 'EXPIRED'::character varying, 'FAILED_MISMATCH'::character varying, 'PAID_LATE'::character varying])::text[]))) NOT VALID;


--
-- Name: tbl_payment chk_payment_status; Type: CHECK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE public.tbl_payment
    ADD CONSTRAINT chk_payment_status CHECK (((status)::text = ANY ((ARRAY['COMPLETED'::character varying, 'REFUNDED'::character varying, 'CANCELLED'::character varying, 'VOIDED'::character varying, 'PENDING'::character varying, 'FAILED'::character varying])::text[]))) NOT VALID;


--
-- Name: tbl_users chk_user_tenant; Type: CHECK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE public.tbl_users
    ADD CONSTRAINT chk_user_tenant CHECK (((is_super_admin = true) OR (tenant_id IS NOT NULL))) NOT VALID;


--
-- Name: khqr_sessions khqr_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_sessions
    ADD CONSTRAINT khqr_sessions_pkey PRIMARY KEY (id);


--
-- Name: khqr_webhook_events khqr_webhook_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_webhook_events
    ADD CONSTRAINT khqr_webhook_events_pkey PRIMARY KEY (event_id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (filename);


--
-- Name: store_settings store_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_settings
    ADD CONSTRAINT store_settings_pkey PRIMARY KEY (id);


--
-- Name: store_settings store_settings_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_settings
    ADD CONSTRAINT store_settings_slug_key UNIQUE (slug);


--
-- Name: tbl_activity_logs tbl_activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_activity_logs
    ADD CONSTRAINT tbl_activity_logs_pkey PRIMARY KEY (id);


--
-- Name: tbl_categories tbl_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_categories
    ADD CONSTRAINT tbl_categories_pkey PRIMARY KEY (id);


--
-- Name: tbl_customers tbl_customers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_customers
    ADD CONSTRAINT tbl_customers_pkey PRIMARY KEY (id);


--
-- Name: tbl_held_sales tbl_held_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_held_sales
    ADD CONSTRAINT tbl_held_sales_pkey PRIMARY KEY (id);


--
-- Name: tbl_order_items tbl_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_order_items
    ADD CONSTRAINT tbl_order_items_pkey PRIMARY KEY (id);


--
-- Name: tbl_orders_details tbl_orders_details_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders_details
    ADD CONSTRAINT tbl_orders_details_pkey PRIMARY KEY (id);


--
-- Name: tbl_orders tbl_orders_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_id_key UNIQUE (id);


--
-- Name: tbl_orders tbl_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_pkey PRIMARY KEY (or_id);


--
-- Name: tbl_orders tbl_orders_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_tracking_code_key UNIQUE (tracking_code);


--
-- Name: tbl_payment_method tbl_payment_method_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment_method
    ADD CONSTRAINT tbl_payment_method_pkey PRIMARY KEY (id);


--
-- Name: tbl_payment tbl_payment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment
    ADD CONSTRAINT tbl_payment_pkey PRIMARY KEY (id);


--
-- Name: tbl_product_images tbl_product_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_product_images
    ADD CONSTRAINT tbl_product_images_pkey PRIMARY KEY (id);


--
-- Name: tbl_products tbl_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_products
    ADD CONSTRAINT tbl_products_pkey PRIMARY KEY (id);


--
-- Name: tbl_service_requests tbl_service_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_service_requests
    ADD CONSTRAINT tbl_service_requests_pkey PRIMARY KEY (serviceid);


--
-- Name: tbl_stock_log tbl_stock_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock_log
    ADD CONSTRAINT tbl_stock_log_pkey PRIMARY KEY (id);


--
-- Name: tbl_stock tbl_stock_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock
    ADD CONSTRAINT tbl_stock_pkey PRIMARY KEY (id);


--
-- Name: tbl_suppliers tbl_suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_suppliers
    ADD CONSTRAINT tbl_suppliers_pkey PRIMARY KEY (id);


--
-- Name: tbl_users tbl_users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_users
    ADD CONSTRAINT tbl_users_email_key UNIQUE (email);


--
-- Name: tbl_users tbl_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_users
    ADD CONSTRAINT tbl_users_pkey PRIMARY KEY (userid);


--
-- Name: tbl_users tbl_users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_users
    ADD CONSTRAINT tbl_users_username_key UNIQUE (username);


--
-- Name: tbl_warranty tbl_warranty_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_warranty
    ADD CONSTRAINT tbl_warranty_pkey PRIMARY KEY (warrantyid);


--
-- Name: tenant_order_counters tenant_order_counters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_order_counters
    ADD CONSTRAINT tenant_order_counters_pkey PRIMARY KEY (tenant_id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_subdomain_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_subdomain_key UNIQUE (subdomain);


--
-- Name: tbl_orders uq_tenant_idempotency; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT uq_tenant_idempotency UNIQUE (tenant_id, idempotency_key);


--
-- Name: tbl_orders uq_tenant_order_no; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT uq_tenant_order_no UNIQUE (tenant_id, order_no);


--
-- Name: tbl_stock uq_tenant_product_stock; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock
    ADD CONSTRAINT uq_tenant_product_stock UNIQUE (tenant_id, productid);


--
-- Name: idx_activity_logs_tenant_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activity_logs_tenant_created ON public.tbl_activity_logs USING btree (tenant_id, created_at DESC);


--
-- Name: idx_categories_tenant_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_tenant_name ON public.tbl_categories USING btree (tenant_id, name);


--
-- Name: idx_customers_tenant_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customers_tenant_name ON public.tbl_customers USING btree (tenant_id, name);


--
-- Name: idx_customers_tenant_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_customers_tenant_phone ON public.tbl_customers USING btree (tenant_id, phone);


--
-- Name: idx_held_sales_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_held_sales_tenant ON public.tbl_held_sales USING btree (tenant_id, user_id);


--
-- Name: idx_khqr_sessions_bakong_hash_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_khqr_sessions_bakong_hash_unique ON public.khqr_sessions USING btree (bakong_hash) WHERE (bakong_hash IS NOT NULL);


--
-- Name: idx_khqr_sessions_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_khqr_sessions_expiry ON public.khqr_sessions USING btree (expires_at);


--
-- Name: idx_khqr_sessions_md5_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_khqr_sessions_md5_unique ON public.khqr_sessions USING btree (md5) WHERE (md5 IS NOT NULL);


--
-- Name: idx_khqr_sessions_status_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_khqr_sessions_status_expiry ON public.khqr_sessions USING btree (status, expires_at);


--
-- Name: idx_khqr_sessions_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_khqr_sessions_tenant ON public.khqr_sessions USING btree (tenant_id);


--
-- Name: idx_khqr_sessions_tenant_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_khqr_sessions_tenant_status ON public.khqr_sessions USING btree (tenant_id, status);


--
-- Name: idx_order_items_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_items_order_id ON public.tbl_order_items USING btree (order_id);


--
-- Name: idx_orders_idempotency; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_idempotency ON public.tbl_orders USING btree (idempotency_key);


--
-- Name: idx_orders_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_source ON public.tbl_orders USING btree (tenant_id, source);


--
-- Name: idx_orders_tenant_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_created ON public.tbl_orders USING btree (tenant_id, created_at);


--
-- Name: idx_orders_tenant_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_date ON public.tbl_orders USING btree (tenant_id, created_at);


--
-- Name: idx_orders_tenant_id_or_id_desc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_id_or_id_desc ON public.tbl_orders USING btree (tenant_id, or_id DESC);


--
-- Name: idx_orders_tenant_order_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_order_date ON public.tbl_orders USING btree (tenant_id, order_date);


--
-- Name: idx_orders_tenant_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_status ON public.tbl_orders USING btree (tenant_id, status);


--
-- Name: idx_orders_tenant_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_status_created ON public.tbl_orders USING btree (tenant_id, status, created_at DESC);


--
-- Name: idx_orders_tenant_status_or_id_desc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tenant_status_or_id_desc ON public.tbl_orders USING btree (tenant_id, status, or_id DESC);


--
-- Name: idx_orders_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_orders_tracking_code ON public.tbl_orders USING btree (tracking_code);


--
-- Name: idx_payment_method_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payment_method_tenant ON public.tbl_payment_method USING btree (tenant_id);


--
-- Name: idx_product_images_product; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_images_product ON public.tbl_product_images USING btree (product_id);


--
-- Name: idx_product_images_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_product_images_tenant ON public.tbl_product_images USING btree (tenant_id);


--
-- Name: idx_products_tenant_category_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_tenant_category_id ON public.tbl_products USING btree (tenant_id, category_id) WHERE (category_id IS NOT NULL);


--
-- Name: idx_products_tenant_id_id_desc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_tenant_id_id_desc ON public.tbl_products USING btree (tenant_id, id DESC);


--
-- Name: idx_products_tenant_published; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_tenant_published ON public.tbl_products USING btree (tenant_id, is_published, status);


--
-- Name: idx_products_tenant_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_products_tenant_status ON public.tbl_products USING btree (tenant_id, status);


--
-- Name: idx_services_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_services_customer ON public.tbl_service_requests USING btree (customerid);


--
-- Name: idx_services_product; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_services_product ON public.tbl_service_requests USING btree (productid);


--
-- Name: idx_services_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_services_tenant ON public.tbl_service_requests USING btree (tenant_id);


--
-- Name: idx_stock_log_tenant_product_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_log_tenant_product_created ON public.tbl_stock_log USING btree (tenant_id, product_id, created_at DESC, id DESC);


--
-- Name: idx_stock_product; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_product ON public.tbl_stock USING btree (productid);


--
-- Name: idx_stock_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_product_id ON public.tbl_stock USING btree (productid);


--
-- Name: idx_stock_productid; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_productid ON public.tbl_stock USING btree (productid);


--
-- Name: idx_store_settings_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_settings_slug ON public.store_settings USING btree (slug);


--
-- Name: idx_store_settings_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_settings_tenant ON public.store_settings USING btree (tenant_id);


--
-- Name: idx_suppliers_tenant_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_suppliers_tenant_name ON public.tbl_suppliers USING btree (tenant_id, sup_name);


--
-- Name: idx_tbl_users_phone_verified; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tbl_users_phone_verified ON public.tbl_users USING btree (phone_verified) WHERE (phone_verified = true);


--
-- Name: idx_users_tenant_userid; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_tenant_userid ON public.tbl_users USING btree (tenant_id, userid);


--
-- Name: idx_warranty_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_warranty_customer ON public.tbl_warranty USING btree (customerid);


--
-- Name: idx_warranty_product; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_warranty_product ON public.tbl_warranty USING btree (productid);


--
-- Name: idx_warranty_tenant; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_warranty_tenant ON public.tbl_warranty USING btree (tenant_id);


--
-- Name: tbl_stock trg_sync_product_stock; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sync_product_stock AFTER INSERT OR UPDATE OF qtyavailable ON public.tbl_stock FOR EACH ROW EXECUTE FUNCTION public.sync_product_stock();


--
-- Name: khqr_sessions khqr_sessions_confirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_sessions
    ADD CONSTRAINT khqr_sessions_confirmed_by_fkey FOREIGN KEY (confirmed_by) REFERENCES public.tbl_users(userid);


--
-- Name: khqr_sessions khqr_sessions_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_sessions
    ADD CONSTRAINT khqr_sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: khqr_sessions khqr_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.khqr_sessions
    ADD CONSTRAINT khqr_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tbl_users(userid) ON DELETE RESTRICT;


--
-- Name: store_settings store_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_settings
    ADD CONSTRAINT store_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_activity_logs tbl_activity_logs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_activity_logs
    ADD CONSTRAINT tbl_activity_logs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_activity_logs tbl_activity_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_activity_logs
    ADD CONSTRAINT tbl_activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tbl_users(userid) ON DELETE SET NULL;


--
-- Name: tbl_categories tbl_categories_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_categories
    ADD CONSTRAINT tbl_categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_customers tbl_customers_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_customers
    ADD CONSTRAINT tbl_customers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_held_sales tbl_held_sales_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_held_sales
    ADD CONSTRAINT tbl_held_sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_order_items tbl_order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_order_items
    ADD CONSTRAINT tbl_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.tbl_orders(or_id) ON DELETE CASCADE;


--
-- Name: tbl_order_items tbl_order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_order_items
    ADD CONSTRAINT tbl_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.tbl_products(id);


--
-- Name: tbl_order_items tbl_order_items_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_order_items
    ADD CONSTRAINT tbl_order_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_orders tbl_orders_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.tbl_customers(id);


--
-- Name: tbl_orders_details tbl_orders_details_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders_details
    ADD CONSTRAINT tbl_orders_details_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.tbl_orders(or_id) ON DELETE CASCADE;


--
-- Name: tbl_orders_details tbl_orders_details_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders_details
    ADD CONSTRAINT tbl_orders_details_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.tbl_products(id) ON DELETE CASCADE;


--
-- Name: tbl_orders_details tbl_orders_details_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders_details
    ADD CONSTRAINT tbl_orders_details_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_orders tbl_orders_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_orders tbl_orders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_orders
    ADD CONSTRAINT tbl_orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tbl_users(userid);


--
-- Name: tbl_payment_method tbl_payment_method_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment_method
    ADD CONSTRAINT tbl_payment_method_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_payment tbl_payment_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment
    ADD CONSTRAINT tbl_payment_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.tbl_orders(id) ON DELETE CASCADE;


--
-- Name: tbl_payment tbl_payment_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_payment
    ADD CONSTRAINT tbl_payment_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_product_images tbl_product_images_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_product_images
    ADD CONSTRAINT tbl_product_images_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.tbl_products(id) ON DELETE CASCADE;


--
-- Name: tbl_products tbl_products_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_products
    ADD CONSTRAINT tbl_products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.tbl_categories(id);


--
-- Name: tbl_products tbl_products_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_products
    ADD CONSTRAINT tbl_products_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.tbl_suppliers(id) ON DELETE SET NULL;


--
-- Name: tbl_products tbl_products_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_products
    ADD CONSTRAINT tbl_products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_service_requests tbl_service_requests_customerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_service_requests
    ADD CONSTRAINT tbl_service_requests_customerid_fkey FOREIGN KEY (customerid) REFERENCES public.tbl_customers(id) ON DELETE SET NULL;


--
-- Name: tbl_service_requests tbl_service_requests_productid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_service_requests
    ADD CONSTRAINT tbl_service_requests_productid_fkey FOREIGN KEY (productid) REFERENCES public.tbl_products(id) ON DELETE SET NULL;


--
-- Name: tbl_service_requests tbl_service_requests_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_service_requests
    ADD CONSTRAINT tbl_service_requests_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_stock_log tbl_stock_log_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock_log
    ADD CONSTRAINT tbl_stock_log_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.tbl_products(id) ON DELETE CASCADE;


--
-- Name: tbl_stock_log tbl_stock_log_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock_log
    ADD CONSTRAINT tbl_stock_log_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_stock_log tbl_stock_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock_log
    ADD CONSTRAINT tbl_stock_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.tbl_users(userid);


--
-- Name: tbl_stock tbl_stock_productid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock
    ADD CONSTRAINT tbl_stock_productid_fkey FOREIGN KEY (productid) REFERENCES public.tbl_products(id) ON DELETE CASCADE;


--
-- Name: tbl_stock tbl_stock_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_stock
    ADD CONSTRAINT tbl_stock_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_suppliers tbl_suppliers_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_suppliers
    ADD CONSTRAINT tbl_suppliers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_users tbl_users_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_users
    ADD CONSTRAINT tbl_users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tbl_warranty tbl_warranty_customerid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_warranty
    ADD CONSTRAINT tbl_warranty_customerid_fkey FOREIGN KEY (customerid) REFERENCES public.tbl_customers(id) ON DELETE SET NULL;


--
-- Name: tbl_warranty tbl_warranty_productid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_warranty
    ADD CONSTRAINT tbl_warranty_productid_fkey FOREIGN KEY (productid) REFERENCES public.tbl_products(id) ON DELETE SET NULL;


--
-- Name: tbl_warranty tbl_warranty_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tbl_warranty
    ADD CONSTRAINT tbl_warranty_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: tenant_order_counters tenant_order_counters_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant_order_counters
    ADD CONSTRAINT tenant_order_counters_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: khqr_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.khqr_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: khqr_webhook_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.khqr_webhook_events ENABLE ROW LEVEL SECURITY;

--
-- Name: schema_migrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

--
-- Name: store_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_activity_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_activity_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_customers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_customers ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_held_sales; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_held_sales ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_orders_details; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_orders_details ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_payment; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_payment ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_payment_method; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_payment_method ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_products ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_service_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_service_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_stock; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_stock ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_stock_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_stock_log ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_suppliers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_suppliers ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_users ENABLE ROW LEVEL SECURITY;

--
-- Name: tbl_warranty; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tbl_warranty ENABLE ROW LEVEL SECURITY;

--
-- Name: tenant_order_counters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tenant_order_counters ENABLE ROW LEVEL SECURITY;

--
-- Name: tenants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--



-- Mark the app migration ledger as fully applied (mirrors database/migrations).
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('001_backfill_tenant_id.sql', '12db1893963e5d81451784617df9a6b6b32e417f1e84ba302a346e250dd1c120') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('002_pos_and_stock_log.sql', '7c53bfc493b820926a326b04b215854aeca81718d46373b20a4da50a8f09d999') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('003_round2_hardening.sql', '88efc28cddcf7aead1d4f596e891ef29b7814f8488be557a35e631b6fa40e366') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('004_round3_hardening.sql', 'ef794321dde44ea29d5019235cd7c33114c2bd76f32f2a763d2937549864dc36') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('005_public_store_and_online_orders.sql', 'dce7807cf3758a3a7e34d5bb99da35c0f5449ade622f798fcec52fa3627b743d') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('006_align_to_live_schema.sql', '68dbea7e936de2ac68c37be7372df6bf5349045ff9ee5f8cc5394332ea34cb8f') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('007_payment_method_held_sales.sql', 'fafb388af1d2bdaf3e75d05f244ef0f627cc99f01e4f22eb0451def1d9ccf315') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('008_missing_columns.sql', '5694aca4032cba43e6490188502f9d4c143704675ebc5658c8f4c1ad6edd4d74') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('009_warranty_and_services.sql', '3d4b720434bd804a0e822e2029a24d0453e433eef1fe8f0eeadb005e7a9f74a3') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('010_sync_product_stock.sql', '58a12d40ae120915588af140e555365ad0c606ad5c25ab485e8f0b32269e7dbb') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('011_backfill_buy_price.sql', 'e83a43e1b5dbae9bc0844ccbfce71d9444b899f5862168c02550e3825ad6a883') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('012_backfill_store_settings.sql', 'f23ff7ffd00f757bcdea1d7fa6bef26a8eded776e4bf0d89c34a1459c3047771') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('013_product_brand_model.sql', 'd5b25ad14f060a1cd1f870a774b1a3b81460194c2edad2706fb1355284f7d33d') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('014_orders_updated_at.sql', '9231f874f7d5139212117a1d808819783a640674cf8c2ca11d35d0e39caa753d') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('015_phase1_hardening.sql', '1453e3e35c2390bc9c65017969e74a2dad2e7eab87dc04f73655760e62ee2301') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('016_must_change_password.sql', '7f71bdcfb3d480ebeed38ff083854167bc78b488d9c6ef3b41a86e3a8cae49a7') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('017_checkout_hardening.sql', '071c407a1b48cbed0b36a7d2ab0407180c196ea0909b3d0351d4d40633e7a0fa') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('018_refunds_and_payments.sql', '290827319843e2cabbe6540957a6d959c829980edf591810eef7e00e4c838fbd') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('019_revert_and_align.sql', 'db0604ec4fc46f8c837deb7ecd066600e2b70ad348239d00d72ac5af6091ddb5') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('020_reconcile_production.sql', '242fe53e378a756347bad35f4178235da8d04cca2085e50ae2847d597f13ce0f') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('021_token_version.sql', '7c8c9f925b880cd2d1c56928f5b2a162ec43ff5b196ddb646dccd6c52e22f04a') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('022_rls_and_revoke.sql', 'd2aee57188c7a4997acde4b223b958205ac0b7c59b98a1f5a5039ca9079471e6') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('023_bakong_subscription_ledger_and_plan.sql', '0c4ca9b3404e6f8266ef5d8d5c167419eba3f75c8424eda3f6a90722845e266d') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('024_backfill_tenant_plan_from_users.sql', '25adb27699d2a82392bcf09642f2d1d13bf97520b9007ff573c6e332bad09d4b') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('025_revoke_default_privileges.sql', '3aa0f0ddd3e4ee79977e97c78d67472cebb3a4fc0db832d669c161a4670b03b1') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('026_hardening_and_ledger.sql', '63a95f22364f9484e350b2f3811f511829c0601c26030cb008d3cb2dc76df72f') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('027_perf_list_indexes.sql', 'ee96ccbdde0993b56bbcd8c6152b6433dce3202e2dc268b426c9c37791f01e6f') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('028_tenants_admin_columns.sql', '35cb8197a27648986860c96d94be04aa52f554d11c930adfd423d16842dd1c79') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('029_tenant_list_indexes.sql', '24d957e1716a5fa1d05cfeffdb387911e738c57afb0cef38b4438a6b292c1089') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('030_activity_log_user_fk_set_null.sql', 'cf22ac2ea468925da03899df69e673bf243e2c9a8e86a60d4235276507204ecf') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('031_phone_otp_2fa.sql', 'f5fc81b2141a191197cb9d34378c1d7b02d04aea6c621839f600a8c22b67030a') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('032_product_images.sql', '8e91b6bcb2352fa5dd34e89ec92b2685b6bb1d1ff93477af62618d1e1e782c83') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('033_totp_2fa.sql', '54ceef82315ed80835bb6ad5f2631bc496a7034d8f1ae780ba3edcc70a65acd6') ON CONFLICT (filename) DO NOTHING;
INSERT INTO public.schema_migrations (filename, checksum) VALUES ('034_query_perf_indexes.sql', 'b3b9d9e3e892babbabdc8c5ba4cfb0849a77ffd83c50a6e44984dfc2add9aab6') ON CONFLICT (filename) DO NOTHING;
