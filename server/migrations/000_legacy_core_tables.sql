-- Idempotent legacy DDL sourced verbatim from database/schema_current.sql. Existing tables are never altered.
CREATE TABLE IF NOT EXISTS `suppliers` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `supplier_code` varchar(30) NOT NULL,
  `supplier_name` varchar(150) NOT NULL,
  `phone` varchar(30) NULL,
  `address` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_suppliers_supplier_code` (`tenant_id`, `supplier_code`),
  KEY `idx_suppliers_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `stock_locations` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `location_code` varchar(30) NOT NULL,
  `location_name` varchar(150) NOT NULL,
  `location_type` varchar(30) NOT NULL,
  `distributor_id` bigint NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_location_distributor` (`distributor_id`),
  UNIQUE KEY `uq_stock_locations_location_code` (`tenant_id`, `location_code`),
  CONSTRAINT `fk_location_distributor` FOREIGN KEY (`distributor_id`) REFERENCES `distributors` (`id`),
  KEY `idx_stock_locations_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `products` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `sku` varchar(50) NOT NULL,
  `product_name` varchar(150) NOT NULL,
  `supplier_id` bigint NULL,
  `unit` varchar(30) NOT NULL DEFAULT 'pcs',
  `purchase_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `distributor_price` decimal(15,2) NOT NULL DEFAULT 0,
  `retail_price` decimal(15,2) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_purchase_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `average_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `min_stock` decimal(15,3) NOT NULL DEFAULT 0,
  `sales_moq` decimal(18,3) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `fk_products_supplier` (`supplier_id`),
  UNIQUE KEY `uq_products_sku` (`tenant_id`, `sku`),
  CONSTRAINT `fk_products_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  KEY `idx_products_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `stock_movements` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `movement_code` varchar(50) NOT NULL,
  `product_id` bigint NOT NULL,
  `from_location_id` bigint NULL,
  `to_location_id` bigint NULL,
  `movement_type` varchar(40) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `reference_type` varchar(50) NULL,
  `reference_id` bigint NULL,
  `note` text NULL,
  `created_by` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_user_id` bigint NULL,
  PRIMARY KEY (`id`),
  KEY `fk_movement_from` (`from_location_id`),
  KEY `fk_movement_product` (`product_id`),
  KEY `fk_movement_to` (`to_location_id`),
  UNIQUE KEY `uq_stock_movements_movement_code` (`tenant_id`, `movement_code`),
  CONSTRAINT `fk_movement_from` FOREIGN KEY (`from_location_id`) REFERENCES `stock_locations` (`id`),
  CONSTRAINT `fk_movement_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  CONSTRAINT `fk_movement_to` FOREIGN KEY (`to_location_id`) REFERENCES `stock_locations` (`id`),
  KEY `idx_stock_movements_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `supplier_payments` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `payment_code` varchar(50) NOT NULL,
  `supplier_id` bigint NOT NULL,
  `payment_date` date NOT NULL,
  `payment_method` varchar(30) NOT NULL DEFAULT 'CASH',
  `cash_account_id` bigint NULL,
  `amount` decimal(15,2) NOT NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_user_id` bigint NULL,
  `posted_at` timestamp NULL,
  `cancelled_at` timestamp NULL,
  `cancelled_by_user_id` bigint NULL,
  `cancellation_reason` text NULL,
  PRIMARY KEY (`id`),
  KEY `fk_supplier_payment_supplier` (`supplier_id`),
  KEY `idx_supplier_payments_cash_account_id` (`cash_account_id`),
  UNIQUE KEY `uq_supplier_payments_payment_code` (`tenant_id`, `payment_code`),
  CONSTRAINT `fk_supplier_payment_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  KEY `idx_supplier_payments_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

