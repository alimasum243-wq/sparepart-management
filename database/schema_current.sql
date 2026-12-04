-- TiDB Cloud production schema reference; updated from the supplied 2026-12-02 production audit.
-- Production reports 58 tables. This snapshot includes DDL for all 58:
-- 51 tenant-scoped operational/audit/session tables, tenant_settings, tenants,
-- 3 global guard tables, auth_password_reset_tokens, and schema_migrations.
-- The 51 tenant-scoped tables carry tenant_id BIGINT NOT NULL DEFAULT 1 and
-- idx_<table>_tenant_id. tenant_settings retains uq_tenant_settings_tenant.
-- users has uq_users_tenant_username; the reported duplicate distributor_id
-- unique indexes remain documented for later cleanup.
-- Business-code UNIQUE keys are tenant-scoped composite keys after migration 033. This is a reference snapshot, NOT a
-- migration or a complete mysqldump.
--
CREATE TABLE `accounting_period_guard` (
  `id` tinyint NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE `accounting_periods` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `period_start` date NOT NULL,
  `period_end` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'OPEN',
  `closed_by_user_id` bigint NULL,
  `closed_at` timestamp NULL,
  `note` varchar(1000) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_accounting_period_status_end` (`status`, `period_end`),
  UNIQUE KEY `uq_accounting_periods_period_start` (`tenant_id`, `period_start`),
  KEY `idx_accounting_periods_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `accounts` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `account_code` varchar(20) NOT NULL,
  `account_name` varchar(150) NOT NULL,
  `account_type` varchar(30) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accounts_account_code` (`tenant_id`, `account_code`),
  KEY `idx_accounts_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `audit_logs` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `user_id` bigint NULL,
  `action` varchar(30) NOT NULL,
  `entity_type` varchar(50) NOT NULL,
  `entity_id` bigint NULL,
  `description` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_entity` (`entity_type`, `entity_id`),
  KEY `idx_audit_user` (`user_id`),
  KEY `idx_audit_logs_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `audit_rule_settings` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` tinyint NOT NULL,
  `retail_drop_threshold_percent` decimal(5,2) NOT NULL DEFAULT 20.00,
  `sales_rise_threshold_percent` decimal(5,2) NOT NULL DEFAULT 20.00,
  `rapid_sales_note_minutes` int NOT NULL DEFAULT 10,
  `updated_by_user_id` bigint NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`tenant_id`,`id`)
) ENGINE=InnoDB;

CREATE TABLE `auth_sessions` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `session_id` char(32) NOT NULL,
  `user_id` bigint NOT NULL,
  `expires_at` datetime NOT NULL,
  `revoked_at` datetime NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`session_id`),
  KEY `idx_auth_sessions_expiry` (`expires_at`),
  KEY `idx_auth_sessions_revoked` (`revoked_at`),
  KEY `idx_auth_sessions_user` (`user_id`),
  KEY `idx_auth_sessions_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `bank_statement_imports` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `import_code` varchar(60) NOT NULL,
  `cash_account_id` bigint NOT NULL,
  `statement_period_start` date NOT NULL,
  `statement_period_end` date NOT NULL,
  `source_file_name` varchar(255) NULL,
  `file_fingerprint` char(64) NULL,
  `status` varchar(20) NOT NULL DEFAULT 'IMPORTED',
  `imported_by_user_id` bigint NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_bank_statement_import_account_period` (`cash_account_id`, `statement_period_start`, `statement_period_end`),
  UNIQUE KEY `uq_bank_statement_file_fingerprint` (`file_fingerprint`),
  UNIQUE KEY `uq_bank_statement_imports_import_code` (`tenant_id`, `import_code`),
  KEY `idx_bank_statement_imports_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `bank_statement_rows` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `import_id` bigint NOT NULL,
  `row_number` int NOT NULL,
  `transaction_date` date NOT NULL,
  `external_reference` varchar(190) NULL,
  `description` varchar(1000) NOT NULL,
  `debit` decimal(15,2) NOT NULL DEFAULT 0,
  `credit` decimal(15,2) NOT NULL DEFAULT 0,
  `running_balance` decimal(15,2) NULL,
  `row_fingerprint` char(64) NOT NULL,
  `match_status` varchar(20) NOT NULL DEFAULT 'UNMATCHED',
  `matched_source_type` varchar(60) NULL,
  `matched_source_id` bigint NULL,
  `matched_journal_entry_id` bigint NULL,
  `matched_by_user_id` bigint NULL,
  `matched_at` timestamp NULL,
  `match_note` varchar(1000) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_bank_statement_rows_source` (`matched_source_type`, `matched_source_id`),
  KEY `idx_bank_statement_rows_status_date` (`import_id`, `match_status`, `transaction_date`),
  UNIQUE KEY `uq_bank_statement_journal_match` (`matched_journal_entry_id`),
  UNIQUE KEY `uq_bank_statement_row_fingerprint` (`import_id`, `row_fingerprint`),
  UNIQUE KEY `uq_bank_statement_row_number` (`import_id`, `row_number`),
  KEY `idx_bank_statement_rows_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `cash_accounts` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `account_code` varchar(30) NOT NULL,
  `account_name` varchar(100) NOT NULL,
  `account_type` varchar(20) NOT NULL DEFAULT 'CASH',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ledger_account_id` bigint NULL,
  `source_type` varchar(20) NOT NULL DEFAULT 'GENERAL',
  PRIMARY KEY (`id`),
  KEY `idx_cash_accounts_ledger_account` (`ledger_account_id`),
  UNIQUE KEY `uq_cash_accounts_account_code` (`tenant_id`, `account_code`),
  KEY `idx_cash_accounts_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `cash_reconciliation_sessions` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `session_code` varchar(60) NOT NULL,
  `cash_account_id` bigint NOT NULL,
  `opened_at` datetime NOT NULL,
  `opening_count` decimal(18,2) NOT NULL,
  `system_opening` decimal(18,2) NOT NULL DEFAULT 0,
  `opening_variance` decimal(18,2) NOT NULL DEFAULT 0,
  `opened_by_user_id` bigint NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'OPEN',
  `closed_at` datetime NULL,
  `closing_count` decimal(18,2) NULL,
  `expected_closing` decimal(18,2) NULL,
  `variance` decimal(18,2) NULL,
  `closed_by_user_id` bigint NULL,
  `notes` varchar(1000) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cash_reconciliation_account_status` (`cash_account_id`, `status`, `opened_at`),
  KEY `idx_cash_reconciliation_date` (`opened_at`, `status`),
  UNIQUE KEY `uq_cash_reconciliation_sessions_session_code` (`tenant_id`, `session_code`),
  KEY `idx_cash_reconciliation_sessions_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `cash_transactions` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `transaction_code` varchar(60) NOT NULL,
  `transaction_type` varchar(20) NOT NULL,
  `transaction_date` date NOT NULL,
  `from_cash_account_id` bigint NULL,
  `to_cash_account_id` bigint NULL,
  `amount` decimal(18,2) NOT NULL,
  `reason` varchar(1000) NOT NULL,
  `journal_entry_id` bigint NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `created_by_user_id` bigint NULL,
  `posted_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cash_transaction_date_type` (`transaction_date`, `transaction_type`),
  KEY `idx_cash_transaction_from` (`from_cash_account_id`),
  KEY `idx_cash_transaction_to` (`to_cash_account_id`),
  UNIQUE KEY `uq_cash_transactions_transaction_code` (`tenant_id`, `transaction_code`),
  KEY `idx_cash_transactions_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `channel_cost_allocations` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `expense_id` bigint NOT NULL,
  `channel` varchar(20) NOT NULL,
  `allocation_amount` decimal(18,2) NOT NULL DEFAULT 0,
  `allocation_note` varchar(500) NULL,
  `created_by_user_id` bigint NULL,
  `updated_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_channel_cost_channel` (`channel`),
  UNIQUE KEY `uq_channel_cost_expense_channel` (`expense_id`, `channel`),
  KEY `idx_channel_cost_allocations_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `consignment_deliveries` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `delivery_code` varchar(50) NOT NULL,
  `distributor_id` bigint NOT NULL,
  `delivery_date` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `notes` text NULL,
  `created_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consignment_distributor_date` (`distributor_id`, `delivery_date`),
  KEY `idx_consignment_status` (`status`),
  UNIQUE KEY `uq_consignment_deliveries_delivery_code` (`tenant_id`, `delivery_code`),
  KEY `idx_consignment_deliveries_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `consignment_delivery_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `delivery_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost_snapshot` decimal(15,2) NOT NULL DEFAULT 0,
  `distributor_price_snapshot` decimal(15,2) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consign_item_delivery` (`delivery_id`),
  KEY `idx_consign_item_product` (`product_id`),
  KEY `idx_consignment_delivery_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `consignment_delivery_print_logs` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `delivery_id` bigint NOT NULL,
  `distributor_id` bigint NOT NULL,
  `user_id` bigint NULL,
  `printed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consignment_print_delivery` (`delivery_id`, `printed_at`),
  KEY `idx_consignment_print_distributor` (`distributor_id`, `printed_at`),
  KEY `idx_consignment_delivery_print_logs_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_consignment_return_request_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `request_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `item_condition` varchar(20) NOT NULL,
  `unit_cost_snapshot` decimal(15,2) NOT NULL DEFAULT 0,
  `distributor_price_snapshot` decimal(15,2) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consignment_return_item_product` (`product_id`),
  UNIQUE KEY `uq_consignment_return_request_item` (`request_id`, `product_id`, `item_condition`),
  KEY `idx_distributor_consignment_return_request_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_consignment_return_requests` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `request_code` varchar(60) NOT NULL,
  `distributor_id` bigint NOT NULL,
  `request_date` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'PENDING',
  `notes` varchar(1000) NULL,
  `submitted_by_user_id` bigint NULL,
  `reviewed_by_user_id` bigint NULL,
  `reviewed_at` timestamp NULL,
  `rejection_reason` varchar(1000) NULL,
  `posted_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consignment_return_distributor_status` (`distributor_id`, `status`, `request_date`),
  KEY `idx_consignment_return_status_date` (`status`, `request_date`),
  UNIQUE KEY `uq_distributor_consignment_return_requests_request_code` (`tenant_id`, `request_code`),
  KEY `idx_distributor_consignment_return_requests_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_payment_allocations` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `payment_submission_id` bigint NOT NULL,
  `sales_report_id` bigint NOT NULL,
  `allocated_amount` decimal(18,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_dist_payment_alloc_payment` (`payment_submission_id`),
  KEY `idx_dist_payment_alloc_report` (`sales_report_id`),
  KEY `idx_distributor_payment_allocations_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_payment_submissions` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `submission_code` varchar(50) NOT NULL,
  `distributor_id` bigint NOT NULL,
  `payment_date` date NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `payment_method` varchar(30) NOT NULL DEFAULT 'TRANSFER',
  `destination_cash_account_id` bigint NULL,
  `proof_reference` varchar(500) NULL,
  `notes` text NULL,
  `status` varchar(20) NOT NULL DEFAULT 'PENDING',
  `submitted_by_user_id` bigint NULL,
  `reviewed_by_user_id` bigint NULL,
  `reviewed_at` timestamp NULL,
  `rejection_reason` text NULL,
  `journal_entry_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_distributor_payment_status` (`distributor_id`, `status`, `payment_date`),
  UNIQUE KEY `uq_distributor_payment_submissions_submission_code` (`tenant_id`, `submission_code`),
  KEY `idx_distributor_payment_submissions_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_sales_report_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `report_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity_sold` decimal(15,3) NOT NULL,
  `unit_price_snapshot` decimal(15,2) NOT NULL,
  `unit_cost_snapshot` decimal(15,2) NOT NULL,
  `line_total` decimal(18,2) NOT NULL,
  `cost_total` decimal(18,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sales_moq_snapshot` decimal(18,3) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_sales_report_item_product` (`product_id`),
  KEY `idx_sales_report_item_report` (`report_id`),
  KEY `idx_distributor_sales_report_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_sales_report_print_logs` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `report_id` bigint NOT NULL,
  `print_number` int NOT NULL,
  `user_id` bigint NULL,
  `printed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sales_report_print_report` (`report_id`, `printed_at`),
  KEY `idx_sales_report_print_user` (`user_id`, `printed_at`),
  UNIQUE KEY `uq_sales_report_print_number` (`report_id`, `print_number`),
  KEY `idx_distributor_sales_report_print_logs_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_sales_reports` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `report_code` varchar(50) NOT NULL,
  `distributor_id` bigint NOT NULL,
  `report_date` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'SUBMITTED',
  `notes` text NULL,
  `submitted_by_user_id` bigint NULL,
  `reviewed_by_user_id` bigint NULL,
  `reviewed_at` timestamp NULL,
  `rejection_reason` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `invoice_code` varchar(60) NULL,
  `sales_area_label` varchar(120) NULL,
  `print_requested_at` datetime NULL,
  `print_requested_by_user_id` bigint NULL,
  `print_request_count` int NOT NULL DEFAULT 0,
  `due_date` date NULL,
  PRIMARY KEY (`id`),
  KEY `idx_distributor_report_status` (`distributor_id`, `status`, `report_date`),
  UNIQUE KEY `uq_distributor_sales_reports_report_code` (`tenant_id`, `report_code`),
  KEY `idx_distributor_sales_reports_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_sales_return_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `distributor_sales_return_id` bigint NOT NULL,
  `sales_report_id` bigint NOT NULL,
  `sales_report_item_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(15,2) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `refund_total` decimal(18,2) NOT NULL,
  `cost_total` decimal(18,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_distributor_return_item_report` (`sales_report_id`),
  KEY `idx_distributor_return_item_report_item` (`sales_report_item_id`),
  KEY `idx_distributor_return_item_return` (`distributor_sales_return_id`),
  KEY `idx_distributor_sales_return_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_sales_returns` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `return_code` varchar(60) NOT NULL,
  `sales_report_id` bigint NOT NULL,
  `distributor_id` bigint NOT NULL,
  `return_date` date NOT NULL,
  `total` decimal(18,2) NULL DEFAULT 0,
  `cost_total` decimal(18,2) NULL DEFAULT 0,
  `status` varchar(20) NULL DEFAULT 'POSTED',
  `notes` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_distributor_sales_return_date` (`return_date`),
  KEY `idx_distributor_sales_return_report` (`sales_report_id`),
  UNIQUE KEY `uq_distributor_sales_returns_return_code` (`tenant_id`, `return_code`),
  KEY `idx_distributor_sales_returns_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_shortage_claim_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `claim_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity_claimed` decimal(15,3) NOT NULL,
  `quantity_approved` decimal(15,3) NOT NULL DEFAULT 0,
  `unit_cost_snapshot` decimal(15,2) NOT NULL DEFAULT 0,
  `charge_amount` decimal(15,2) NOT NULL DEFAULT 0,
  `decision_note` varchar(1000) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_shortage_claim_item_claim` (`claim_id`),
  KEY `idx_shortage_claim_item_product` (`product_id`),
  KEY `idx_distributor_shortage_claim_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributor_shortage_claims` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `claim_code` varchar(60) NOT NULL,
  `distributor_id` bigint NOT NULL,
  `delivery_id` bigint NULL,
  `claim_date` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'PENDING',
  `notes` varchar(1000) NULL,
  `evidence_reference` varchar(1000) NULL,
  `submitted_by_user_id` bigint NULL,
  `reviewed_by_user_id` bigint NULL,
  `reviewed_at` timestamp NULL,
  `rejection_reason` varchar(1000) NULL,
  `approved_charge_amount` decimal(15,2) NOT NULL DEFAULT 0,
  `settlement_status` varchar(20) NOT NULL DEFAULT 'UNSETTLED',
  `settled_amount` decimal(15,2) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_shortage_claim_delivery` (`delivery_id`, `status`),
  KEY `idx_shortage_claim_distributor_status` (`distributor_id`, `status`, `claim_date`),
  UNIQUE KEY `uq_shortage_claim_code` (`claim_code`),
  KEY `idx_distributor_shortage_claims_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `distributors` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `distributor_code` varchar(30) NOT NULL,
  `distributor_name` varchar(150) NOT NULL,
  `phone` varchar(30) NULL,
  `address` text NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_distributors_distributor_code` (`tenant_id`, `distributor_code`),
  KEY `idx_distributors_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `expenses` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `expense_code` varchar(50) NOT NULL,
  `expense_date` date NOT NULL,
  `category` varchar(100) NOT NULL,
  `description` text NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_method` varchar(30) NOT NULL DEFAULT 'CASH',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_user_id` bigint NULL,
  `posted_at` timestamp NULL,
  `cancelled_at` timestamp NULL,
  `cancelled_by_user_id` bigint NULL,
  `cancellation_reason` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_expenses_expense_code` (`tenant_id`, `expense_code`),
  KEY `idx_expenses_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `inventory_adjustment_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `adjustment_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `system_qty` decimal(15,3) NOT NULL DEFAULT 0,
  `counted_qty` decimal(15,3) NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `line_total` decimal(18,2) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_inventory_adjustment_item_product` (`product_id`),
  UNIQUE KEY `uq_inventory_adjustment_product` (`adjustment_id`, `product_id`),
  KEY `idx_inventory_adjustment_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `journal_entries` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `journal_code` varchar(50) NOT NULL,
  `journal_date` date NOT NULL,
  `source_type` varchar(50) NULL,
  `source_id` bigint NULL,
  `description` text NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `created_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_journal_date` (`journal_date`),
  KEY `idx_journal_source` (`source_type`, `source_id`),
  UNIQUE KEY `uq_journal_entries_journal_code` (`tenant_id`, `journal_code`),
  KEY `idx_journal_entries_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `journal_lines` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `journal_entry_id` bigint NOT NULL,
  `account_id` bigint NOT NULL,
  `debit` decimal(18,2) NOT NULL DEFAULT 0,
  `credit` decimal(18,2) NOT NULL DEFAULT 0,
  `description` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_journal_account` (`account_id`),
  KEY `idx_journal_entry` (`journal_entry_id`),
  KEY `idx_journal_lines_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `opening_balance_batches` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `batch_code` varchar(60) NOT NULL,
  `cash_account_id` bigint NOT NULL,
  `ledger_account_id` bigint NOT NULL,
  `balance_date` date NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `notes` varchar(500) NULL,
  `journal_entry_id` bigint NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `created_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_opening_balance_batches_date` (`balance_date`),
  UNIQUE KEY `uq_opening_balance_batches_batch_code` (`tenant_id`, `batch_code`),
  UNIQUE KEY `uq_opening_balance_cash_account` (`cash_account_id`),
  UNIQUE KEY `uq_opening_balance_journal` (`journal_entry_id`),
  UNIQUE KEY `uq_opening_balance_ledger_account` (`ledger_account_id`),
  KEY `idx_opening_balance_batches_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `opening_balances` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `account_id` bigint NOT NULL,
  `amount` decimal(18,2) NOT NULL DEFAULT 0,
  `balance_date` date NOT NULL,
  `description` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `batch_id` bigint NULL,
  `journal_entry_id` bigint NULL,
  `created_by_user_id` bigint NULL,
  PRIMARY KEY (`id`),
  KEY `idx_opening_account` (`account_id`),
  KEY `idx_opening_balances_journal` (`journal_entry_id`),
  UNIQUE KEY `uq_opening_balance_batch_account` (`batch_id`, `account_id`),
  KEY `idx_opening_balances_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `owner_setup_guard` (
  `id` tinyint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

CREATE TABLE `product_price_history` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `effective_date` date NOT NULL,
  `purchase_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `last_purchase_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `average_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `distributor_price` decimal(15,2) NOT NULL DEFAULT 0,
  `retail_price` decimal(15,2) NOT NULL DEFAULT 0,
  `source` varchar(30) NOT NULL DEFAULT 'MANUAL',
  `changed_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_product_price_history_product_date` (`product_id`, `effective_date`),
  KEY `idx_product_price_history_source` (`source`),
  KEY `idx_product_price_history_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `products` (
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

CREATE TABLE `purchase_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `purchase_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `line_total` decimal(15,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_purchase_item_header` (`purchase_id`),
  KEY `idx_purchase_item_product` (`product_id`),
  CONSTRAINT `fk_purchase_item_header` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`),
  CONSTRAINT `fk_purchase_item_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`),
  KEY `idx_purchase_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `purchase_return_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `purchase_return_id` bigint NOT NULL,
  `purchase_item_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `line_total` decimal(18,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_purchase_return_item_purchase_item` (`purchase_item_id`),
  KEY `idx_purchase_return_item_return` (`purchase_return_id`),
  KEY `idx_purchase_return_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `purchase_returns` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `return_code` varchar(60) NOT NULL,
  `purchase_id` bigint NOT NULL,
  `return_date` date NOT NULL,
  `total` decimal(18,2) NOT NULL DEFAULT 0,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `notes` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `payable_offset_amount` decimal(18,2) NOT NULL DEFAULT 0,
  `supplier_credit_amount` decimal(18,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_purchase_return_date` (`return_date`),
  KEY `idx_purchase_return_purchase` (`purchase_id`),
  UNIQUE KEY `uq_purchase_returns_return_code` (`tenant_id`, `return_code`),
  KEY `idx_purchase_returns_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `purchases` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `purchase_code` varchar(50) NOT NULL,
  `supplier_invoice_no` varchar(100) NULL,
  `supplier_id` bigint NOT NULL,
  `purchase_date` date NOT NULL,
  `due_date` date NULL,
  `subtotal` decimal(15,2) NOT NULL DEFAULT 0,
  `discount` decimal(15,2) NOT NULL DEFAULT 0,
  `shipping_cost` decimal(15,2) NOT NULL DEFAULT 0,
  `grand_total` decimal(15,2) NOT NULL DEFAULT 0,
  `notes` text NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by_user_id` bigint NULL,
  `posted_at` timestamp NULL,
  `cancelled_at` timestamp NULL,
  `cancelled_by_user_id` bigint NULL,
  `cancellation_reason` text NULL,
  `cash_account_id` bigint NULL,
  PRIMARY KEY (`id`),
  KEY `idx_purchase_supplier` (`supplier_id`),
  UNIQUE KEY `uq_purchases_purchase_code` (`tenant_id`, `purchase_code`),
  CONSTRAINT `fk_purchase_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  KEY `idx_purchases_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `retail_sale_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `sale_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(15,2) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `line_total` decimal(18,2) NOT NULL,
  `cost_total` decimal(18,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `price_override_reason` varchar(500) NULL,
  `sku_snapshot` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_retail_sale_item_product` (`product_id`),
  KEY `idx_retail_sale_item_sale` (`sale_id`),
  KEY `idx_retail_sale_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `retail_sale_print_logs` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `sale_id` bigint NOT NULL,
  `user_id` bigint NULL,
  `printed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_retail_receipt_print_sale` (`sale_id`, `printed_at`),
  KEY `idx_retail_receipt_print_user` (`user_id`, `printed_at`),
  KEY `idx_retail_sale_print_logs_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `retail_sale_return_items` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `retail_sale_return_id` bigint NOT NULL,
  `retail_sale_item_id` bigint NOT NULL,
  `product_id` bigint NOT NULL,
  `product_name_snapshot` varchar(150) NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(15,2) NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `refund_total` decimal(18,2) NOT NULL,
  `cost_total` decimal(18,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_retail_sale_return_item_return` (`retail_sale_return_id`),
  KEY `idx_retail_sale_return_item_sale_item` (`retail_sale_item_id`),
  KEY `idx_retail_sale_return_items_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `retail_sale_returns` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `return_code` varchar(60) NOT NULL,
  `retail_sale_id` bigint NOT NULL,
  `return_date` date NOT NULL,
  `refund_total` decimal(18,2) NULL DEFAULT 0,
  `cost_total` decimal(18,2) NULL DEFAULT 0,
  `status` varchar(20) NULL DEFAULT 'POSTED',
  `notes` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_retail_sale_return_date` (`return_date`),
  KEY `idx_retail_sale_return_sale` (`retail_sale_id`),
  UNIQUE KEY `uq_retail_sale_returns_return_code` (`tenant_id`, `return_code`),
  KEY `idx_retail_sale_returns_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `retail_sales` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `sale_code` varchar(50) NOT NULL,
  `sale_date` date NOT NULL,
  `cash_account_id` bigint NOT NULL,
  `subtotal` decimal(18,2) NOT NULL DEFAULT 0,
  `total` decimal(18,2) NOT NULL DEFAULT 0,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `journal_entry_id` bigint NULL,
  `created_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_retail_sale_date` (`sale_date`),
  KEY `idx_retail_sale_status` (`status`),
  UNIQUE KEY `uq_retail_sales_sale_code` (`tenant_id`, `sale_code`),
  KEY `idx_retail_sales_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `stock_locations` (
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

CREATE TABLE `stock_movements` (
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

CREATE TABLE `supplier_credit_notes` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `credit_code` varchar(60) NOT NULL,
  `supplier_id` bigint NOT NULL,
  `purchase_return_id` bigint NOT NULL,
  `original_amount` decimal(18,2) NOT NULL,
  `remaining_amount` decimal(18,2) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'OPEN',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_supplier_credit_supplier_status` (`supplier_id`, `status`),
  UNIQUE KEY `uq_supplier_credit_notes_credit_code` (`tenant_id`, `credit_code`),
  UNIQUE KEY `uq_supplier_credit_return` (`purchase_return_id`),
  KEY `idx_supplier_credit_notes_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `supplier_credit_settlements` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `settlement_code` varchar(60) NOT NULL,
  `credit_note_id` bigint NOT NULL,
  `supplier_id` bigint NOT NULL,
  `settlement_type` varchar(30) NOT NULL,
  `purchase_id` bigint NULL,
  `cash_account_id` bigint NULL,
  `settlement_date` date NOT NULL,
  `amount` decimal(18,2) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'POSTED',
  `journal_entry_id` bigint NULL,
  `created_by_user_id` bigint NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_supplier_credit_settlement_date` (`settlement_date`),
  KEY `idx_supplier_credit_settlement_note` (`credit_note_id`),
  KEY `idx_supplier_credit_settlement_purchase` (`purchase_id`),
  UNIQUE KEY `uq_supplier_credit_settlements_settlement_code` (`tenant_id`, `settlement_code`),
  UNIQUE KEY `uq_supplier_credit_settlement_journal` (`journal_entry_id`),
  KEY `idx_supplier_credit_settlements_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `supplier_payment_allocations` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `supplier_payment_id` bigint NOT NULL,
  `purchase_id` bigint NOT NULL,
  `allocated_amount` decimal(15,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_allocation_payment` (`supplier_payment_id`),
  KEY `idx_allocation_purchase` (`purchase_id`),
  CONSTRAINT `fk_allocation_payment` FOREIGN KEY (`supplier_payment_id`) REFERENCES `supplier_payments` (`id`),
  CONSTRAINT `fk_allocation_purchase` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`),
  KEY `idx_supplier_payment_allocations_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `supplier_payments` (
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

CREATE TABLE `suppliers` (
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

CREATE TABLE `users` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL,
  `username` varchar(100) NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `role` varchar(30) NOT NULL DEFAULT 'STAFF',
  `password_hash` varchar(255) NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `distributor_id` bigint NULL,
  `email` varchar(190) NULL,
  `phone` varchar(50) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_distributor_id` (`distributor_id`),
  UNIQUE KEY `uq_users_single_distributor_login` (`distributor_id`),
  UNIQUE KEY `uq_users_tenant_username` (`tenant_id`,`username`),
  KEY `idx_users_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;


CREATE TABLE `inventory_adjustments` (
  `tenant_id` bigint NOT NULL DEFAULT 1,
  `id` bigint NOT NULL AUTO_INCREMENT,
  `adjustment_code` varchar(60) NOT NULL,
  `adjustment_type` varchar(20) NOT NULL,
  `adjustment_date` date NOT NULL,
  `location_id` bigint NOT NULL,
  `damaged_location_id` bigint NULL,
  `reason` varchar(1000) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'DRAFT',
  `created_by_user_id` bigint NULL,
  `approved_by_user_id` bigint NULL,
  `posted_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_inventory_adjustments_adjustment_code` (`tenant_id`, `adjustment_code`),
  KEY `idx_inventory_adjustment_date_status` (`adjustment_date`,`status`),
  KEY `idx_inventory_adjustment_location` (`location_id`),
  KEY `idx_inventory_adjustments_tenant_id` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `tenants` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tenant_code` varchar(30) NOT NULL,
  `business_name` varchar(150) NOT NULL,
  `plan_tier` varchar(20) NOT NULL DEFAULT 'FREE',
  `status` varchar(20) NOT NULL DEFAULT 'ACTIVE',
  `expires_at` datetime NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenants_code` (`tenant_code`)
) ENGINE=InnoDB;

CREATE TABLE `tenant_settings` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tenant_id` bigint NOT NULL,
  `business_phone` varchar(30) NULL,
  `business_address` text NULL,
  `wa_gateway_provider` varchar(30) NULL,
  `wa_gateway_api_key` varchar(255) NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenant_settings_tenant` (`tenant_id`)
) ENGINE=InnoDB;

CREATE TABLE `auth_password_reset_tokens` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint NOT NULL,
  `code_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `consumed_at` datetime NULL,
  `attempts` int NOT NULL DEFAULT 0,
  `locked_at` datetime NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_auth_password_reset_user` (`user_id`, `consumed_at`, `expires_at`),
  KEY `idx_auth_password_reset_expiry` (`expires_at`)
) ENGINE=InnoDB;

CREATE TABLE `schema_migrations` (
  `version` varchar(120) NOT NULL,
  `checksum` varchar(64) NOT NULL,
  `applied_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `applied_by` varchar(100) DEFAULT NULL,
  `notes` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`version`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;



CREATE TABLE `user_oauth_identities` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `tenant_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `provider` varchar(16) NOT NULL,
  `provider_user_id` varchar(191) NOT NULL,
  `email` varchar(190) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_oauth_provider_identity` (`provider`,`provider_user_id`),
  KEY `idx_user_oauth_tenant_user` (`tenant_id`,`user_id`)
) ENGINE=InnoDB;
