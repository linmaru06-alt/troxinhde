-- ==============================================================================
-- TRỌ XINH: SỬA LỖI NOT NULL CỘT CŨ TRÊN k23_wallets & k23_wallet_transactions
-- Migration: 065_fix_k23_wallets_user_id_and_topup_rpc.sql
-- An toàn 100% Idempotent - Bảo toàn toàn bộ dữ liệu hiện có (Không DROP TABLE)
-- ==============================================================================

-- 1. Đồng bộ hai cột owner_id / user_id (nếu bảng cũ còn cột user_id)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallets'
          AND column_name = 'user_id'
    ) THEN
        ALTER TABLE public.k23_wallets ALTER COLUMN user_id DROP NOT NULL;

        UPDATE public.k23_wallets
        SET owner_id = user_id
        WHERE owner_id IS NULL AND user_id IS NOT NULL;

        UPDATE public.k23_wallets
        SET user_id = owner_id
        WHERE user_id IS NULL AND owner_id IS NOT NULL;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallet_transactions'
          AND column_name = 'user_id'
    ) THEN
        ALTER TABLE public.k23_wallet_transactions ALTER COLUMN user_id DROP NOT NULL;

        UPDATE public.k23_wallet_transactions
        SET owner_id = user_id
        WHERE owner_id IS NULL AND user_id IS NOT NULL;

        UPDATE public.k23_wallet_transactions
        SET user_id = owner_id
        WHERE user_id IS NULL AND owner_id IS NOT NULL;
    END IF;
END $$;

-- 2. Gỡ ràng buộc NOT NULL trên TẤT CẢ các cột cũ ngoài schema mới của k23_wallets & k23_wallet_transactions
-- Xử lý dứt điểm mọi lỗi tương tự: user_id, description, type, amount, balance_after...
DO $$
DECLARE
    v_col RECORD;
BEGIN
    FOR v_col IN
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallets'
          AND is_nullable = 'NO'
          AND column_name NOT IN ('id', 'owner_id', 'balance_real_xu', 'balance_bonus_xu', 'created_at', 'updated_at')
    LOOP
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', v_col.table_name, v_col.column_name);
    END LOOP;

    FOR v_col IN
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallet_transactions'
          AND is_nullable = 'NO'
          AND column_name NOT IN ('id', 'wallet_id', 'owner_id', 'amount_real_xu', 'amount_bonus_xu', 'transaction_type', 'reason', 'created_at')
    LOOP
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', v_col.table_name, v_col.column_name);
    END LOOP;
END $$;

-- 3. Đảm bảo unique constraint trên owner_id để ON CONFLICT (owner_id) luôn hoạt động
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_k23_wallets_owner'
    ) THEN
        ALTER TABLE public.k23_wallets ADD CONSTRAINT uq_k23_wallets_owner UNIQUE (owner_id);
    END IF;
END $$;

-- 4. Đồng bộ tự động user_id <-> owner_id trên k23_wallets (nếu có cột user_id cũ)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallets'
          AND column_name = 'user_id'
    ) THEN
        CREATE OR REPLACE FUNCTION public.fn_sync_k23_wallet_legacy_user_id()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $fn$
        BEGIN
            IF NEW.owner_id IS NOT NULL AND NEW.user_id IS NULL THEN
                NEW.user_id := NEW.owner_id;
            ELSIF NEW.user_id IS NOT NULL AND NEW.owner_id IS NULL THEN
                NEW.owner_id := NEW.user_id;
            END IF;
            RETURN NEW;
        END;
        $fn$;

        DROP TRIGGER IF EXISTS trg_sync_k23_wallet_legacy_user_id ON public.k23_wallets;
        CREATE TRIGGER trg_sync_k23_wallet_legacy_user_id
            BEFORE INSERT OR UPDATE ON public.k23_wallets
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_sync_k23_wallet_legacy_user_id();
    END IF;
END $$;

-- 5. Đồng bộ tự động description <-> reason trên k23_wallet_transactions (nếu có cột description cũ)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'k23_wallet_transactions'
          AND column_name = 'description'
    ) THEN
        UPDATE public.k23_wallet_transactions
        SET description = reason
        WHERE description IS NULL AND reason IS NOT NULL;

        UPDATE public.k23_wallet_transactions
        SET reason = description
        WHERE (reason IS NULL OR reason = '') AND description IS NOT NULL;

        CREATE OR REPLACE FUNCTION public.fn_sync_k23_wallet_tx_description()
        RETURNS TRIGGER
        LANGUAGE plpgsql
        AS $fn$
        BEGIN
            IF NEW.description IS NULL AND NEW.reason IS NOT NULL THEN
                NEW.description := NEW.reason;
            ELSIF (NEW.reason IS NULL OR NEW.reason = '') AND NEW.description IS NOT NULL THEN
                NEW.reason := NEW.description;
            END IF;
            RETURN NEW;
        END;
        $fn$;

        DROP TRIGGER IF EXISTS trg_sync_k23_wallet_tx_description ON public.k23_wallet_transactions;
        CREATE TRIGGER trg_sync_k23_wallet_tx_description
            BEFORE INSERT OR UPDATE ON public.k23_wallet_transactions
            FOR EACH ROW
            EXECUTE FUNCTION public.fn_sync_k23_wallet_tx_description();
    END IF;
END $$;
