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

-- v9: Kushtet e shërbimit — kopjet e versioneve dhe pranimet e klientëve
CREATE TABLE IF NOT EXISTS terms_snapshots (
  sha256      TEXT PRIMARY KEY,
  version     TEXT NOT NULL,
  content     TEXT NOT NULL,              -- JSON i saktë i kushteve që u shfaqën (sq + ar + njoftimi + kutia)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS terms_acceptances (
  id                       SERIAL PRIMARY KEY,
  order_id                 INT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  customer_name            TEXT NOT NULL,
  customer_email           TEXT NOT NULL,
  product                  TEXT NOT NULL,
  amount_cents             INT NOT NULL,
  currency                 TEXT NOT NULL,
  crypto_amount            NUMERIC(12,2),
  payment_method           TEXT NOT NULL,
  terms_version            TEXT NOT NULL,
  terms_sha256             TEXT NOT NULL REFERENCES terms_snapshots(sha256),
  notice_text              TEXT NOT NULL,
  checkbox_text            TEXT NOT NULL,
  accepted                 BOOLEAN NOT NULL CHECK (accepted),
  accepted_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  client_ip                TEXT,
  user_agent               TEXT,
  page_language            TEXT,
  installation_activated_at TIMESTAMPTZ,
  installation_activated_by INT REFERENCES users(id),
  activation_notified_at   TIMESTAMPTZ,
  activation_notified_by   INT REFERENCES users(id),
  activation_channel       TEXT,
  activation_message       TEXT,
  refund_type              TEXT CHECK (refund_type IN ('CHANGE_OF_MIND','DEFECT','NON_DELIVERY','STATUTORY','BEFORE_WORK','WORK_STARTED')),
  refund_requested_at      TIMESTAMPTZ,
  refund_taxes_cents       INT NOT NULL DEFAULT 0,
  refund_tax_note          TEXT,
  refund_work_cents        INT,
  refund_manual_cents      INT,
  refund_status            TEXT NOT NULL DEFAULT 'NONE' CHECK (refund_status IN ('NONE','REQUESTED','INELIGIBLE','MANUAL_REVIEW','APPROVED','REJECTED','REFUNDED')),
  refund_notes             TEXT,
  refund_decided_by        INT REFERENCES users(id),
  refund_decided_at        TIMESTAMPTZ,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS terms_acc_email_idx ON terms_acceptances(lower(customer_email));
CREATE INDEX IF NOT EXISTS terms_acc_accepted_idx ON terms_acceptances(accepted_at);
-- kopja e pranimit nuk ndryshohet më pas (as nga paneli)
CREATE OR REPLACE FUNCTION terms_acceptance_lock() RETURNS trigger AS $$
BEGIN
  IF NEW.order_id <> OLD.order_id OR NEW.customer_name <> OLD.customer_name OR NEW.customer_email <> OLD.customer_email
     OR NEW.product <> OLD.product OR NEW.amount_cents <> OLD.amount_cents OR NEW.currency <> OLD.currency
     OR NEW.terms_version <> OLD.terms_version OR NEW.terms_sha256 <> OLD.terms_sha256 OR NEW.notice_text <> OLD.notice_text
     OR NEW.checkbox_text <> OLD.checkbox_text OR NEW.accepted <> OLD.accepted OR NEW.accepted_at <> OLD.accepted_at THEN
    RAISE EXCEPTION 'terms acceptance record is immutable';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS terms_acceptance_lock_trg ON terms_acceptances;
CREATE TRIGGER terms_acceptance_lock_trg BEFORE UPDATE ON terms_acceptances FOR EACH ROW EXECUTE FUNCTION terms_acceptance_lock();
CREATE OR REPLACE FUNCTION terms_snapshot_lock() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'terms snapshot is immutable'; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS terms_snapshot_lock_trg ON terms_snapshots;
CREATE TRIGGER terms_snapshot_lock_trg BEFORE UPDATE OR DELETE ON terms_snapshots FOR EACH ROW EXECUTE FUNCTION terms_snapshot_lock();
ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS note TEXT;

-- v10: llogaritë e klientëve (të ndara nga stafi), token-at e aktivizimit, lidhja me porositë
CREATE TABLE IF NOT EXISTS customers (
  id                SERIAL PRIMARY KEY,
  email             TEXT NOT NULL,
  name              TEXT NOT NULL,
  password_hash     TEXT,
  status            TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','DISABLED')),
  email_verified_at TIMESTAMPTZ,
  telegram_chat_id  TEXT,
  telegram_username TEXT,
  delivery_method   TEXT NOT NULL DEFAULT 'EMAIL' CHECK (delivery_method IN ('EMAIL','TELEGRAM')),
  lang              TEXT NOT NULL DEFAULT 'en',
  session_version   INT NOT NULL DEFAULT 0,
  created_from_order INT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at      TIMESTAMPTZ,
  last_login_at     TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_email_uq ON customers (lower(email));
CREATE TABLE IF NOT EXISTS customer_tokens (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  purpose     TEXT NOT NULL CHECK (purpose IN ('ACTIVATE','RESET','TGLINK','VERIFY')),
  token_hash  TEXT NOT NULL UNIQUE,
  channel     TEXT,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_tokens_cust_idx ON customer_tokens(customer_id, purpose);
CREATE TABLE IF NOT EXISTS customer_email_changes (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  old_email   TEXT NOT NULL,
  new_email   TEXT NOT NULL,
  changed_by  INT REFERENCES users(id),
  reason      TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id INT REFERENCES customers(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_method TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS account_status TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_failed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_lang TEXT;
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at);
CREATE INDEX IF NOT EXISTS orders_email_lower_idx ON orders(lower(customer_email));
-- email-i i llogarisë nuk ndryshon, përveç korrigjimit nga administratori (që regjistrohet te customer_email_changes)
CREATE OR REPLACE FUNCTION customer_email_lock() RETURNS trigger AS $$
BEGIN
  IF lower(NEW.email) <> lower(OLD.email) AND current_setting('gg.email_correction', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'customer email is locked';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS customer_email_lock_trg ON customers;
CREATE TRIGGER customer_email_lock_trg BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION customer_email_lock();

-- v11: programi i partnerëve (3 nivele), portofoli me libër kontabël dhe mbrojtja nga mashtrimi.
-- Vetëm shtesa: asgjë ekzistuese nuk fshihet ose ndryshohet.
CREATE TABLE IF NOT EXISTS aff_config_versions (
  id           SERIAL PRIMARY KEY,
  config       JSONB NOT NULL,
  reason       TEXT NOT NULL,
  published_by INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS affiliates (
  id                  SERIAL PRIMARY KEY,
  customer_id         INT NOT NULL UNIQUE REFERENCES customers(id),
  code                TEXT NOT NULL UNIQUE,
  public_name         TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','UNDER_REVIEW','SUSPENDED')),
  sponsor_id          INT REFERENCES affiliates(id),
  sponsor_source      TEXT,
  terms_version       TEXT NOT NULL,
  terms_accepted_at   TIMESTAMPTZ NOT NULL,
  marketing_accepted_at TIMESTAMPTZ NOT NULL,
  reg_ip_hash         TEXT,
  reg_ua              TEXT,
  risk_score          INT NOT NULL DEFAULT 0,
  rank                TEXT NOT NULL DEFAULT 'BRONZE',
  rank_rate_bps       INT NOT NULL DEFAULT 2000,
  rank_checked_at     TIMESTAMPTZ,
  leaderboard_opt_in  BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret_enc     TEXT,
  totp_enabled_at     TIMESTAMPTZ,
  kyc_status          TEXT NOT NULL DEFAULT 'NONE' CHECK (kyc_status IN ('NONE','PENDING','VERIFIED','REJECTED')),
  kyc_note            TEXT,
  kyc_reviewed_by     INT REFERENCES users(id),
  kyc_reviewed_at     TIMESTAMPTZ,
  payout_method       TEXT CHECK (payout_method IN ('USDT_TRC20','IBAN')),
  payout_details_enc  TEXT,
  payout_masked       TEXT,
  payout_hash         TEXT,
  payout_verified_at  TIMESTAMPTZ,
  payout_hold_until   TIMESTAMPTZ,
  code_changed_at     TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sponsor_id IS NULL OR sponsor_id <> id)
);
CREATE INDEX IF NOT EXISTS affiliates_sponsor_idx ON affiliates(sponsor_id);
CREATE INDEX IF NOT EXISTS affiliates_payout_hash_idx ON affiliates(payout_hash);
-- sponsori origjinal nuk ndryshon kurrë (vetëm korrigjim administrativ i dokumentuar, me çelës sesioni)
CREATE OR REPLACE FUNCTION aff_sponsor_lock() RETURNS trigger AS $$
BEGIN
  IF NEW.sponsor_id IS DISTINCT FROM OLD.sponsor_id AND current_setting('gg.sponsor_correction', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'affiliate sponsor is immutable';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS aff_sponsor_lock_trg ON affiliates;
CREATE TRIGGER aff_sponsor_lock_trg BEFORE UPDATE ON affiliates FOR EACH ROW EXECUTE FUNCTION aff_sponsor_lock();
CREATE TABLE IF NOT EXISTS aff_codes (
  code         TEXT PRIMARY KEY,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  kind         TEXT NOT NULL DEFAULT 'DEFAULT',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aff_clicks (
  id           BIGSERIAL PRIMARY KEY,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  visitor_id   TEXT NOT NULL,
  campaign     TEXT,
  product      TEXT,
  landing      TEXT,
  referer_host TEXT,
  ip_hash      TEXT,
  is_bot       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aff_clicks_aff_idx ON aff_clicks(affiliate_id, created_at);
CREATE TABLE IF NOT EXISTS aff_attributions (
  id           SERIAL PRIMARY KEY,
  visitor_id   TEXT NOT NULL UNIQUE,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  campaign     TEXT,
  product      TEXT,
  click_id     BIGINT,
  customer_id  INT REFERENCES customers(id),
  first_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS aff_attr_customer_idx ON aff_attributions(customer_id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_attribution_id INT REFERENCES aff_attributions(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_affiliate_id INT REFERENCES affiliates(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_campaign TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_status TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS aff_base_cents INT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_status TEXT;
CREATE INDEX IF NOT EXISTS orders_aff_idx ON orders(aff_affiliate_id);
CREATE TABLE IF NOT EXISTS aff_commissions (
  id                 SERIAL PRIMARY KEY,
  public_id          TEXT NOT NULL UNIQUE,
  order_id           INT NOT NULL REFERENCES orders(id),
  affiliate_id       INT NOT NULL REFERENCES affiliates(id),
  level              INT NOT NULL CHECK (level BETWEEN 1 AND 3),
  rate_bps           INT NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  base_cents         INT NOT NULL CHECK (base_cents >= 0),
  amount_cents       INT NOT NULL CHECK (amount_cents >= 0),
  reserve_cents      INT NOT NULL DEFAULT 0 CHECK (reserve_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'EUR',
  status             TEXT NOT NULL CHECK (status IN ('PENDING','UNDER_REVIEW','AVAILABLE','RESERVED','FROZEN','PROCESSING','PAID','REVERSED','CANCELLED')),
  bucket             TEXT NOT NULL DEFAULT 'pending',
  status_before_freeze TEXT,
  config_version     INT,
  rank_at_sale       TEXT,
  sale_at            TIMESTAMPTZ NOT NULL,
  release_at         TIMESTAMPTZ NOT NULL,
  reserve_release_at TIMESTAMPTZ NOT NULL,
  released_at        TIMESTAMPTZ,
  reserve_released_at TIMESTAMPTZ,
  note               TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, level),
  UNIQUE (order_id, affiliate_id)
);
CREATE INDEX IF NOT EXISTS aff_comm_aff_idx ON aff_commissions(affiliate_id, created_at);
CREATE TABLE IF NOT EXISTS aff_commission_events (
  id            BIGSERIAL PRIMARY KEY,
  commission_id INT NOT NULL REFERENCES aff_commissions(id),
  from_status   TEXT,
  to_status     TEXT NOT NULL,
  amount_cents  INT,
  reason        TEXT NOT NULL,
  user_id       INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- libri kontabël me hyrje të dyfishta: çdo lëvizje = dy rreshta me shumë 0; nuk ndryshohet as fshihet
CREATE TABLE IF NOT EXISTS aff_ledger (
  id            BIGSERIAL PRIMARY KEY,
  txn_id        TEXT NOT NULL,
  account       TEXT NOT NULL,
  affiliate_id  INT REFERENCES affiliates(id),
  amount_cents  INT NOT NULL,
  commission_id INT REFERENCES aff_commissions(id),
  withdrawal_id INT,
  memo          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aff_ledger_aff_idx ON aff_ledger(affiliate_id, account);
CREATE INDEX IF NOT EXISTS aff_ledger_txn_idx ON aff_ledger(txn_id);
CREATE OR REPLACE FUNCTION aff_ledger_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'ledger entries are immutable'; END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS aff_ledger_immutable_trg ON aff_ledger;
CREATE TRIGGER aff_ledger_immutable_trg BEFORE UPDATE OR DELETE ON aff_ledger FOR EACH ROW EXECUTE FUNCTION aff_ledger_immutable();
CREATE TABLE IF NOT EXISTS aff_withdrawals (
  id             SERIAL PRIMARY KEY,
  public_id      TEXT NOT NULL UNIQUE,
  affiliate_id   INT NOT NULL REFERENCES affiliates(id),
  amount_cents   INT NOT NULL CHECK (amount_cents > 0),
  currency       TEXT NOT NULL DEFAULT 'EUR',
  status         TEXT NOT NULL CHECK (status IN ('REQUESTED','UNDER_REVIEW','APPROVED','PROCESSING','COMPLETED','REJECTED','CANCELLED','FAILED')),
  method         TEXT NOT NULL,
  destination_masked TEXT NOT NULL,
  destination_enc TEXT NOT NULL,
  reviewed_by    INT REFERENCES users(id),
  reason         TEXT,
  payout_ref     TEXT,
  proof          BYTEA,
  proof_mime     TEXT,
  requested_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at   TIMESTAMPTZ
);
-- vetëm një tërheqje e hapur njëkohësisht për partner
CREATE UNIQUE INDEX IF NOT EXISTS aff_withdraw_open_uq ON aff_withdrawals(affiliate_id) WHERE status IN ('REQUESTED','UNDER_REVIEW','APPROVED','PROCESSING');
CREATE TABLE IF NOT EXISTS aff_rank_history (
  id           SERIAL PRIMARY KEY,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  from_rank    TEXT,
  to_rank      TEXT NOT NULL,
  rate_bps     INT NOT NULL,
  qualified_directs INT NOT NULL,
  personal_sales INT NOT NULL,
  basis        TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aff_risk_flags (
  id           SERIAL PRIMARY KEY,
  affiliate_id INT REFERENCES affiliates(id),
  order_id     INT REFERENCES orders(id),
  signal       TEXT NOT NULL,
  points       INT NOT NULL,
  evidence     JSONB NOT NULL DEFAULT '{}'::jsonb,
  status       TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CONFIRMED','DISMISSED')),
  reviewed_by  INT REFERENCES users(id),
  resolution   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS aff_risk_aff_idx ON aff_risk_flags(affiliate_id, status);
CREATE TABLE IF NOT EXISTS aff_appeals (
  id           SERIAL PRIMARY KEY,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  message      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACCEPTED','REJECTED')),
  response     TEXT,
  reviewed_by  INT REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at  TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS aff_audit (
  id           BIGSERIAL PRIMARY KEY,
  affiliate_id INT REFERENCES affiliates(id),
  actor_user   INT REFERENCES users(id),
  actor_affiliate INT REFERENCES affiliates(id),
  action       TEXT NOT NULL,
  detail       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
DROP TRIGGER IF EXISTS aff_audit_immutable_trg ON aff_audit;
CREATE TRIGGER aff_audit_immutable_trg BEFORE UPDATE OR DELETE ON aff_audit FOR EACH ROW EXECUTE FUNCTION aff_ledger_immutable();
CREATE TABLE IF NOT EXISTS aff_kyc_docs (
  id           SERIAL PRIMARY KEY,
  affiliate_id INT NOT NULL REFERENCES affiliates(id),
  data_enc     TEXT NOT NULL,
  mime         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aff_materials (
  id           SERIAL PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('IMAGE','LOGO','VIDEO','STORY','TEXT','DESCRIPTION','PERFORMANCE','DISCLOSURE','DISCLAIMER')),
  title        TEXT NOT NULL,
  body         TEXT,
  url          TEXT,
  lang         TEXT NOT NULL DEFAULT 'en',
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aff_campaigns (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  robot_slug   TEXT,
  bonus_bps    INT NOT NULL DEFAULT 0 CHECK (bonus_bps BETWEEN 0 AND 1000),
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS robot_costs (
  robot_id            INT PRIMARY KEY REFERENCES robots(id),
  processing_fee_bps  INT NOT NULL DEFAULT 0,
  processing_fixed_cents INT NOT NULL DEFAULT 0,
  install_cents       INT NOT NULL DEFAULT 0,
  support_cents       INT NOT NULL DEFAULT 0,
  license_cents       INT NOT NULL DEFAULT 0,
  tax_bps             INT NOT NULL DEFAULT 0,
  other_cents         INT NOT NULL DEFAULT 0,
  min_margin_bps      INT NOT NULL DEFAULT 0,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS aff_recon_runs (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL,
  ok          BOOLEAN NOT NULL,
  findings    JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- v12: gjendja e rimbursimit në Whop (në pritje / i kryer / dështoi), që komisionet të ngrihen dhe jo të kthehen para kohe
ALTER TABLE orders ADD COLUMN IF NOT EXISTS whop_refund_status TEXT;

-- v13: Giveaways — dhuratat me short. Vetëm shtesa: asgjë ekzistuese nuk ndryshohet.
CREATE TABLE IF NOT EXISTS giveaways (
  id                 SERIAL PRIMARY KEY,
  slug               TEXT NOT NULL UNIQUE,
  title              TEXT NOT NULL,
  prize_name         TEXT NOT NULL,
  prize_description  TEXT NOT NULL DEFAULT '',
  prize_value_cents  INT NOT NULL DEFAULT 0 CHECK (prize_value_cents >= 0),
  currency           TEXT NOT NULL DEFAULT 'EUR',
  rules              TEXT NOT NULL DEFAULT '',
  privacy_notice     TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','PAUSED','CLOSED','COMPLETED','ARCHIVED')),
  published          BOOLEAN NOT NULL DEFAULT FALSE,
  starts_at          TIMESTAMPTZ,
  ends_at            TIMESTAMPTZ,
  show_countdown     BOOLEAN NOT NULL DEFAULT TRUE,
  require_email_verification BOOLEAN NOT NULL DEFAULT FALSE,
  claim_days         INT NOT NULL DEFAULT 7 CHECK (claim_days BETWEEN 1 AND 365),
  next_ticket        INT NOT NULL DEFAULT 1,
  banner             BYTEA,
  banner_mime        TEXT,
  banner_v           INT NOT NULL DEFAULT 0,
  closed_at          TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  archived_at        TIMESTAMPTZ,
  created_by         INT REFERENCES users(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE TABLE IF NOT EXISTS giveaway_entries (
  id                 SERIAL PRIMARY KEY,
  giveaway_id        INT NOT NULL REFERENCES giveaways(id) ON DELETE RESTRICT,
  ticket             INT NOT NULL,
  full_name          TEXT NOT NULL,
  email              TEXT NOT NULL,
  email_norm         TEXT NOT NULL,
  telegram           TEXT NOT NULL,
  telegram_norm      TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING_VERIFICATION','ACTIVE','DISQUALIFIED')),
  verify_token_hash  TEXT UNIQUE,
  verified_at        TIMESTAMPTZ,
  disqualified_at    TIMESTAMPTZ,
  disqualified_by    INT REFERENCES users(id),
  disqualify_reason  TEXT,
  ip_hash            TEXT,
  user_agent         TEXT,
  risk_score         INT NOT NULL DEFAULT 0,
  risk_flags         JSONB NOT NULL DEFAULT '[]'::jsonb,
  consent_at         TIMESTAMPTZ NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- një pjesëmarrje për email / Telegram në çdo giveaway (pa dallim shkronjash të mëdha/vogla, pas normalizimit)
  UNIQUE (giveaway_id, email_norm),
  UNIQUE (giveaway_id, telegram_norm),
  UNIQUE (giveaway_id, ticket),
  CHECK (email_norm = lower(email_norm)),
  CHECK (telegram_norm = lower(telegram_norm))
);
CREATE INDEX IF NOT EXISTS giveaway_entries_g_idx ON giveaway_entries(giveaway_id, status, ticket);
CREATE INDEX IF NOT EXISTS giveaway_entries_ip_idx ON giveaway_entries(giveaway_id, ip_hash);
CREATE TABLE IF NOT EXISTS giveaway_prizes (
  id           SERIAL PRIMARY KEY,
  giveaway_id  INT NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  quantity     INT NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 1000),
  value_cents  INT CHECK (value_cents IS NULL OR value_cents >= 0),
  sort_order   INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS giveaway_prizes_g_idx ON giveaway_prizes(giveaway_id, sort_order);
CREATE TABLE IF NOT EXISTS giveaway_draws (
  id                 SERIAL PRIMARY KEY,
  giveaway_id        INT NOT NULL REFERENCES giveaways(id) ON DELETE RESTRICT,
  round              INT NOT NULL,
  entry_id           INT NOT NULL REFERENCES giveaway_entries(id),
  ticket             INT NOT NULL,
  eligible_count     INT NOT NULL CHECK (eligible_count > 0),
  eligible_ids       JSONB NOT NULL,          -- lista e ngrirë e pjesëmarrësve (sipas biletës) në momentin e shortit
  eligible_sha256    TEXT NOT NULL,
  random_index       INT NOT NULL CHECK (random_index >= 0 AND random_index < eligible_count),
  rng                TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'WINNER' CHECK (status IN ('WINNER','VOID')),
  void_cause         TEXT CHECK (void_cause IN ('DISQUALIFIED','UNCLAIMED')),
  void_reason        TEXT,
  voided_by          INT REFERENCES users(id),
  voided_at          TIMESTAMPTZ,
  claim_status       TEXT NOT NULL DEFAULT 'UNCLAIMED' CHECK (claim_status IN ('UNCLAIMED','CLAIMED','DELIVERED')),
  claimed_at         TIMESTAMPTZ,
  delivered_at       TIMESTAMPTZ,
  drawn_by           INT REFERENCES users(id),
  drawn_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- v14: disa dhurata dhe disa fitues për giveaway (çdo vend/slot = një dhuratë)
ALTER TABLE giveaway_draws ADD COLUMN IF NOT EXISTS slot INT NOT NULL DEFAULT 1;
ALTER TABLE giveaway_draws ADD COLUMN IF NOT EXISTS prize_id INT REFERENCES giveaway_prizes(id);
ALTER TABLE giveaway_draws DROP CONSTRAINT IF EXISTS giveaway_draws_giveaway_id_round_key;
DROP INDEX IF EXISTS giveaway_one_winner_uq;
CREATE UNIQUE INDEX IF NOT EXISTS giveaway_draws_round_slot_uq ON giveaway_draws(giveaway_id, round, slot);
-- një fitues i vlefshëm për çdo vend, dhe një person fiton vetëm një herë në të njëjtin giveaway
CREATE UNIQUE INDEX IF NOT EXISTS giveaway_slot_winner_uq ON giveaway_draws(giveaway_id, slot) WHERE status = 'WINNER';
CREATE UNIQUE INDEX IF NOT EXISTS giveaway_entry_winner_uq ON giveaway_draws(giveaway_id, entry_id) WHERE status = 'WINNER';
-- giveaway-t e vjetër (një çmim) marrin dhuratën e tyre si rresht
INSERT INTO giveaway_prizes (giveaway_id, name, quantity, value_cents, sort_order)
  SELECT g.id, g.prize_name, 1, NULLIF(g.prize_value_cents, 0), 0 FROM giveaways g WHERE NOT EXISTS (SELECT 1 FROM giveaway_prizes p WHERE p.giveaway_id = g.id);
UPDATE giveaway_draws d SET prize_id = (SELECT p.id FROM giveaway_prizes p WHERE p.giveaway_id = d.giveaway_id ORDER BY p.sort_order, p.id LIMIT 1) WHERE d.prize_id IS NULL;
-- shorti nuk ndryshohet: vetëm statusi (anulim me arsye) dhe dorëzimi i çmimit
CREATE OR REPLACE FUNCTION giveaway_draw_lock() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'giveaway draws cannot be deleted'; END IF;
  IF NEW.giveaway_id <> OLD.giveaway_id OR NEW.round <> OLD.round OR NEW.entry_id <> OLD.entry_id OR NEW.ticket <> OLD.ticket
     OR NEW.eligible_count <> OLD.eligible_count OR NEW.eligible_ids <> OLD.eligible_ids OR NEW.eligible_sha256 <> OLD.eligible_sha256
     OR NEW.random_index <> OLD.random_index OR NEW.rng <> OLD.rng OR NEW.drawn_at <> OLD.drawn_at OR NEW.drawn_by IS DISTINCT FROM OLD.drawn_by
     OR NEW.slot <> OLD.slot OR NEW.prize_id IS DISTINCT FROM OLD.prize_id
     OR (OLD.status = 'VOID' AND NEW.status <> 'VOID') THEN
    RAISE EXCEPTION 'giveaway draw is immutable';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS giveaway_draw_lock_trg ON giveaway_draws;
CREATE TRIGGER giveaway_draw_lock_trg BEFORE UPDATE OR DELETE ON giveaway_draws FOR EACH ROW EXECUTE FUNCTION giveaway_draw_lock();
CREATE TABLE IF NOT EXISTS giveaway_audit (
  id           BIGSERIAL PRIMARY KEY,
  giveaway_id  INT REFERENCES giveaways(id),
  entry_id     INT REFERENCES giveaway_entries(id),
  user_id      INT REFERENCES users(id),
  action       TEXT NOT NULL,
  detail       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS giveaway_audit_g_idx ON giveaway_audit(giveaway_id, created_at);
DROP TRIGGER IF EXISTS giveaway_audit_immutable_trg ON giveaway_audit;
CREATE TRIGGER giveaway_audit_immutable_trg BEFORE UPDATE OR DELETE ON giveaway_audit FOR EACH ROW EXECUTE FUNCTION aff_ledger_immutable();
-- mbrojtja nga spam-i: sfidat e CAPTCHA-s (përdoren një herë) dhe kufiri i kërkesave
CREATE TABLE IF NOT EXISTS giveaway_challenges (
  nonce       TEXT PRIMARY KEY,
  used_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS giveaway_hits (
  id          BIGSERIAL PRIMARY KEY,
  ip_hash     TEXT NOT NULL,
  kind        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS giveaway_hits_idx ON giveaway_hits(ip_hash, kind, created_at);

-- v15: vlerat JSON të ruajtura gabimisht si tekst (driveri i Supabase) → listë/objekt i vërtetë
UPDATE giveaway_entries SET risk_flags = (risk_flags #>> '{}')::jsonb WHERE jsonb_typeof(risk_flags) = 'string';
UPDATE aff_risk_flags SET evidence = (evidence #>> '{}')::jsonb WHERE jsonb_typeof(evidence) = 'string';

-- v16: rivendosja e fjalëkalimit të stafit me link në email (një përdorim, 30 minuta)
CREATE TABLE IF NOT EXISTS staff_password_resets (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_pw_resets_user_idx ON staff_password_resets(user_id, created_at);
