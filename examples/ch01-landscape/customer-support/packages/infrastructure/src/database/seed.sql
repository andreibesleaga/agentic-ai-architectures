-- Customers (10)
INSERT OR IGNORE INTO customers (client_id, name, email) VALUES
  ('CLT-001', 'Alice Johnson', 'alice@example.com'),
  ('CLT-002', 'Bob Smith', 'bob@example.com'),
  ('CLT-003', 'Carol Davis', 'carol@example.com'),
  ('CLT-004', 'Dan Wilson', 'dan@example.com'),
  ('CLT-005', 'Eve Martinez', 'eve@example.com'),
  ('CLT-006', 'Frank Brown', 'frank@example.com'),
  ('CLT-007', 'Grace Lee', 'grace@example.com'),
  ('CLT-008', 'Hank Taylor', 'hank@example.com'),
  ('CLT-009', 'Ivy Chen', 'ivy@example.com'),
  ('CLT-010', 'Jack White', 'jack@example.com');

-- Products (20)
INSERT OR IGNORE INTO products (sku, name, category, price) VALUES
  ('LAP-PRO-15', 'ProBook Laptop 15"', 'laptop', 1299.99),
  ('LAP-AIR-13', 'AirBook Laptop 13"', 'laptop', 999.99),
  ('LAP-STU-14', 'StudentBook 14"', 'laptop', 699.99),
  ('PHN-PRO-MAX', 'SmartPhone Pro Max', 'phone', 1199.99),
  ('PHN-PRO', 'SmartPhone Pro', 'phone', 999.99),
  ('PHN-LITE', 'SmartPhone Lite', 'phone', 499.99),
  ('TAB-PRO-12', 'ProTab 12"', 'tablet', 899.99),
  ('TAB-AIR-10', 'AirTab 10"', 'tablet', 599.99),
  ('TAB-MINI-8', 'MiniTab 8"', 'tablet', 399.99),
  ('ACC-KBRD', 'Wireless Keyboard', 'accessory', 149.99),
  ('ACC-MOUSE', 'Precision Mouse', 'accessory', 79.99),
  ('ACC-CHRG', 'Fast Charger 65W', 'accessory', 49.99),
  ('ACC-CASE-L', 'Laptop Case 15"', 'accessory', 59.99),
  ('ACC-CASE-P', 'Phone Case Pro', 'accessory', 39.99),
  ('ACC-HDPH', 'Noise-Cancel Headphones', 'accessory', 299.99),
  ('LAP-GAM-17', 'GameBook 17"', 'laptop', 1899.99),
  ('PHN-FOLD', 'SmartPhone Fold', 'phone', 1799.99),
  ('TAB-PRO-15', 'ProTab 15" XL', 'tablet', 1199.99),
  ('ACC-DOCK', 'Universal Dock Station', 'accessory', 199.99),
  ('ACC-STYLUS', 'ProStylus Pen', 'accessory', 129.99);

-- Warranties
INSERT OR IGNORE INTO warranties (customer_id, product_id, purchase_date, expiry_date, tier, status) VALUES
  (1, 1, '2025-01-15', '2027-01-15', 'premium', 'active'),
  (1, 10, '2025-03-20', '2026-03-20', 'basic', 'active'),
  (2, 4, '2024-06-10', '2026-06-10', 'extended', 'active'),
  (2, 15, '2025-02-01', '2027-02-01', 'premium', 'active'),
  (3, 7, '2024-11-01', '2025-11-01', 'basic', 'expired'),
  (3, 2, '2025-05-15', '2027-05-15', 'extended', 'active'),
  (4, 16, '2025-08-20', '2027-08-20', 'premium', 'active'),
  (5, 5, '2024-03-01', '2025-03-01', 'basic', 'expired'),
  (5, 8, '2025-09-10', '2027-09-10', 'extended', 'active'),
  (6, 3, '2025-07-01', '2026-07-01', 'basic', 'active'),
  (7, 17, '2025-11-15', '2027-11-15', 'premium', 'active'),
  (8, 6, '2025-04-01', '2026-04-01', 'basic', 'active'),
  (9, 9, '2025-06-20', '2027-06-20', 'extended', 'active'),
  (10, 18, '2025-01-10', '2027-01-10', 'premium', 'active');

-- Orders
INSERT OR IGNORE INTO orders (customer_id, product_id, order_date, amount, status) VALUES
  (1, 1, '2025-01-15', 1299.99, 'delivered'),
  (1, 10, '2025-03-20', 149.99, 'delivered'),
  (2, 4, '2024-06-10', 1199.99, 'delivered'),
  (2, 15, '2025-02-01', 299.99, 'delivered'),
  (3, 7, '2024-11-01', 899.99, 'delivered'),
  (3, 2, '2025-05-15', 999.99, 'delivered'),
  (4, 16, '2025-08-20', 1899.99, 'delivered'),
  (5, 5, '2024-03-01', 999.99, 'delivered'),
  (5, 8, '2025-09-10', 599.99, 'delivered'),
  (6, 3, '2025-07-01', 699.99, 'delivered'),
  (7, 17, '2025-11-15', 1799.99, 'delivered'),
  (8, 6, '2025-04-01', 499.99, 'delivered'),
  (9, 9, '2025-06-20', 399.99, 'delivered'),
  (10, 18, '2025-01-10', 1199.99, 'delivered'),
  (1, 12, '2025-12-01', 49.99, 'delivered'),
  (2, 14, '2025-10-05', 39.99, 'returned');
