-- 1% Albania — skema e databazës (PostgreSQL)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'SUPPORT' CHECK (role IN ('OWNER','SUPPORT')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS robots (
  id              SERIAL PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  entries         INT NOT NULL,
  pair            TEXT NOT NULL DEFAULT 'XAUUSD',
  price_cents     INT NOT NULL DEFAULT 0,
  currency        TEXT NOT NULL DEFAULT 'EUR',
  pay_link_pok    TEXT,
  pay_link_crypto TEXT,
  image_url       TEXT,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS orders (
  id                 SERIAL PRIMARY KEY,
  number             INT NOT NULL UNIQUE DEFAULT nextval('order_number_seq'),
  robot_id           INT NOT NULL REFERENCES robots(id),
  customer_name      TEXT NOT NULL,
  customer_email     TEXT NOT NULL,
  customer_telegram  TEXT NOT NULL,
  mt5_id             TEXT,
  amount_cents       INT NOT NULL DEFAULT 0,
  currency           TEXT NOT NULL DEFAULT 'EUR',
  payment_method     TEXT NOT NULL CHECK (payment_method IN ('POK','CRYPTO','FREE','MANUAL')),
  payment_status     TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING','PAID','CANCELLED','REFUNDED')),
  payment_ref        TEXT,
  paid_at            TIMESTAMPTZ,
  install_status     TEXT NOT NULL DEFAULT 'PENDING' CHECK (install_status IN ('PENDING','IN_PROGRESS','DONE')),
  installed_at       TIMESTAMPTZ,
  telegram_token     TEXT NOT NULL UNIQUE,
  telegram_chat_id   TEXT,
  telegram_topic_id  TEXT,
  assigned_to        INT REFERENCES users(id),
  notes              TEXT,
  source             TEXT NOT NULL DEFAULT 'WEB',
  is_sample          BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders(created_at);
CREATE INDEX IF NOT EXISTS orders_paid_idx ON orders(paid_at);

CREATE TABLE IF NOT EXISTS order_events (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id    INT REFERENCES users(id),
  type       TEXT NOT NULL,
  message    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events(order_id);

CREATE TABLE IF NOT EXISTS results (
  id          SERIAL PRIMARY KEY,
  robot_id    INT NOT NULL REFERENCES robots(id) ON DELETE CASCADE,
  period      TEXT NOT NULL CHECK (period IN ('30D','90D','YEAR')),
  source      TEXT NOT NULL CHECK (source IN ('REAL','DEMO','BACKTEST')),
  return_pct  NUMERIC(10,2) NOT NULL,
  max_dd_pct  NUMERIC(6,2) NOT NULL,
  trades      INT NOT NULL,
  win_pct     NUMERIC(5,2),
  lot         TEXT,
  from_date   DATE,
  to_date     DATE,
  verify_url  TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (robot_id, period, source)
);

-- v2: cilësimet (adresat e portofoleve, kursi) dhe pagesat USDT sipas rrjetit
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS crypto_network TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS crypto_amount NUMERIC(12,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS crypto_address TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_hash TEXT;

-- v3: fotot e pagesës që dërgon klienti
CREATE TABLE IF NOT EXISTS payment_proofs (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  mime       TEXT NOT NULL,
  size_bytes INT NOT NULL,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_proofs_order_idx ON payment_proofs(order_id);

-- v4: grupi i Telegramit ku është krijuar tema e porosisë
ALTER TABLE orders ADD COLUMN IF NOT EXISTS telegram_topic_chat TEXT;
CREATE INDEX IF NOT EXISTS orders_tg_chat_idx ON orders(telegram_chat_id);
CREATE INDEX IF NOT EXISTS orders_tg_topic_idx ON orders(telegram_topic_chat, telegram_topic_id);

-- v5: Whop, verifikimi automatik, pastrimi, mbrojtja e login-it
ALTER TABLE robots ADD COLUMN IF NOT EXISTS whop_plan_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS whop_checkout_id TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS auto_cancelled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_ip TEXT;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_method_check CHECK (payment_method IN ('POK','CRYPTO','FREE','MANUAL','WHOP'));
CREATE INDEX IF NOT EXISTS orders_tx_hash_idx ON orders(tx_hash);
CREATE INDEX IF NOT EXISTS orders_whop_checkout_idx ON orders(whop_checkout_id);
CREATE INDEX IF NOT EXISTS orders_client_ip_idx ON orders(client_ip, created_at);
CREATE TABLE IF NOT EXISTS login_attempts (
  id         SERIAL PRIMARY KEY,
  ip         TEXT,
  email      TEXT,
  ok         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts(created_at);
CREATE TABLE IF NOT EXISTS webhook_events (
  id         TEXT PRIMARY KEY,
  source     TEXT NOT NULL,
  type       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- v6: produkti i robotit në Whop (krijohet vetë herën e parë)
ALTER TABLE robots ADD COLUMN IF NOT EXISTS whop_product_id TEXT;

-- v7: kush e konfirmoi pagesën (WHOP / BLOCKCHAIN = automatikisht, MANUAL = me dorë)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_by TEXT;
UPDATE orders SET paid_by = 'WHOP' WHERE paid_by IS NULL AND payment_status = 'PAID' AND payment_ref LIKE 'pay\_%';
UPDATE orders SET paid_by = 'BLOCKCHAIN' WHERE paid_by IS NULL AND payment_status = 'PAID' AND tx_hash IS NOT NULL AND tx_hash = payment_ref;

-- v8: sesionet e vjetra bëhen të pavlefshme kur ndryshon fjalëkalimi
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 0;
