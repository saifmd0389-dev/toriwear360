-- Additive migration for Customer Custom PNG Print & Modification Orders
ALTER TABLE `orders`
  ADD COLUMN `isCustomOrder` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `orderType` VARCHAR(191) NOT NULL DEFAULT 'STANDARD';

CREATE INDEX `orders_isCustomOrder_idx` ON `orders`(`isCustomOrder`);

ALTER TABLE `order_items`
  ADD COLUMN `isCustomDesign` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `customDesignUrl` TEXT NULL,
  ADD COLUMN `customDesignFilename` VARCHAR(191) NULL,
  ADD COLUMN `customPlacement` VARCHAR(191) NULL,
  ADD COLUMN `customFitStyle` VARCHAR(191) NULL,
  ADD COLUMN `customNotes` TEXT NULL;
