-- Synthetic fixture for testing migration 008 on the disposable local stack only.
INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000004', 'authenticated', 'authenticated',
        'step546b-customer@example.invalid', '', now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());
INSERT INTO public.profiles (id, role, display_name)
VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000004', 'customer', 'CI synthetic customer');
INSERT INTO public.jobs (id, customer_id, trade, issue, urgency, language, status,
                         safety_flag, safety_reasons, locality, exact_address)
VALUES ('b4f7b2f2-8d7a-4c0f-90d1-000000000005',
        'b4f7b2f2-8d7a-4c0f-90d1-000000000004',
        'plumbing', 'Synthetic legacy address migration fixture', 'Normal', 'EN', 'draft',
        false, '{}', 'Hyderabad', 'CI synthetic address 12 Example Road');
SELECT 'PASS: synthetic legacy address fixture inserted for migration 008' AS result;
