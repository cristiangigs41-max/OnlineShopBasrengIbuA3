-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Nov 28, 2026 at 03:51 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `basreng_ibua3prabumulih`
--

-- --------------------------------------------------------

--
-- Table structure for table `carts`
--

CREATE TABLE `carts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `carts`
--

INSERT INTO `carts` (`id`, `user_id`, `created_at`, `updated_at`) VALUES
(1, 2, '2026-11-28 14:40:07', '2026-11-28 14:40:07'),
(2, 3, '2026-11-28 14:44:46', '2026-11-28 14:44:46');

-- --------------------------------------------------------

--
-- Table structure for table `cart_items`
--

CREATE TABLE `cart_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `cart_id` bigint(20) UNSIGNED NOT NULL,
  `product_size_id` bigint(20) UNSIGNED NOT NULL,
  `flavor` varchar(40) NOT NULL,
  `qty` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `categories`
--

CREATE TABLE `categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `categories`
--

INSERT INTO `categories` (`id`, `name`, `slug`, `created_at`, `updated_at`) VALUES
(1, 'Basreng', 'basreng', '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(2, 'Pangsit', 'pangsit', '2026-11-22 16:52:32', '2026-11-22 16:52:32');

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `code` varchar(20) NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `phone` varchar(20) NOT NULL,
  `address` text NOT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `status` enum('Pending','Diproses','Dikirim','Selesai','Dibatalkan') NOT NULL DEFAULT 'Pending',
  `total` bigint(20) UNSIGNED NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`id`, `code`, `user_id`, `phone`, `address`, `latitude`, `longitude`, `status`, `total`, `created_at`, `updated_at`) VALUES
(1, 'A3-0001', 2, '0895321381120', 'jl. balai adat baru (belakang sdn 17 prabumulih sukaraja)', NULL, NULL, 'Selesai', 55000, '2026-11-28 14:44:11', '2026-11-28 14:47:41'),
(2, 'A3-0002', 3, '08136049024', 'Jl. Masjid Al-Hizrah maju dikit dari masjid, pagar hitam', NULL, NULL, 'Selesai', 85000, '2026-11-28 14:46:47', '2026-11-28 14:47:40');

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

CREATE TABLE `order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `product_size_id` bigint(20) UNSIGNED DEFAULT NULL,
  `product_name` varchar(255) NOT NULL,
  `size_label` varchar(30) NOT NULL,
  `flavor` varchar(40) NOT NULL,
  `qty` int(10) UNSIGNED NOT NULL,
  `price` int(10) UNSIGNED NOT NULL,
  `subtotal` bigint(20) UNSIGNED NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_items`
--

INSERT INTO `order_items` (`id`, `order_id`, `product_size_id`, `product_name`, `size_label`, `flavor`, `qty`, `price`, `subtotal`, `created_at`, `updated_at`) VALUES
(1, 1, 5, 'Basreng Bulat', 'Pack 5K', 'Pedas Daun Jeruk', 1, 5000, 5000, '2026-11-28 14:44:11', '2026-11-28 14:44:11'),
(2, 1, 9, 'Keripik Pangsit', 'Pack 5K', 'Original Daun Jeruk', 1, 5000, 5000, '2026-11-28 14:44:11', '2026-11-28 14:44:11'),
(3, 1, 3, 'Basreng Balok', '1/2 Kg', 'Original Daun Jeruk', 1, 45000, 45000, '2026-11-28 14:44:11', '2026-11-28 14:44:11'),
(4, 2, 10, 'Keripik Pangsit', 'Pack 10K', 'Original Daun Jeruk', 1, 10000, 10000, '2026-11-28 14:46:47', '2026-11-28 14:46:47'),
(5, 2, 10, 'Keripik Pangsit', 'Pack 10K', 'Pedas Daun Jeruk', 1, 10000, 10000, '2026-11-28 14:46:47', '2026-11-28 14:46:47'),
(6, 2, 2, 'Basreng Balok', 'Pack 10K', 'Original Daun Jeruk', 1, 10000, 10000, '2026-11-28 14:46:47', '2026-11-28 14:46:47'),
(7, 2, 2, 'Basreng Balok', 'Pack 10K', 'Pedas Daun Jeruk', 1, 10000, 10000, '2026-11-28 14:46:47', '2026-11-28 14:46:47'),
(8, 2, 7, 'Basreng Bulat', '1/2 Kg', 'Pedas Daun Jeruk', 1, 45000, 45000, '2026-11-28 14:46:47', '2026-11-28 14:46:47');

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `method` varchar(40) NOT NULL,
  `amount` bigint(20) UNSIGNED NOT NULL,
  `status` enum('Belum Dibayar','Dibayar') NOT NULL DEFAULT 'Belum Dibayar',
  `paid_at` timestamp NULL DEFAULT NULL,
  `proof` varchar(255) DEFAULT NULL,
  `delivery_proof` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `payments`
--

INSERT INTO `payments` (`id`, `order_id`, `method`, `amount`, `status`, `paid_at`, `proof`, `delivery_proof`, `created_at`, `updated_at`) VALUES
(1, 1, 'COD (Bayar di Tempat)', 55000, 'Dibayar', '2026-11-28 14:47:41', NULL, 'delivery-proofs/06f182327eb8180cc35aa86ea7f2fafd.jpeg', '2026-11-28 14:44:11', '2026-11-28 14:47:41'),
(2, 2, 'COD (Bayar di Tempat)', 85000, 'Dibayar', '2026-11-28 14:47:40', NULL, 'delivery-proofs/f47b6f84402cb453b19c27d91d411c10.jpeg', '2026-11-28 14:46:47', '2026-11-28 14:47:40');

-- --------------------------------------------------------

--
-- Table structure for table `personal_access_tokens`
--

CREATE TABLE `personal_access_tokens` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tokenable_type` varchar(255) NOT NULL,
  `tokenable_id` bigint(20) UNSIGNED NOT NULL,
  `name` text NOT NULL,
  `token` varchar(64) NOT NULL,
  `abilities` text DEFAULT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `personal_access_tokens`
--

-- (data token sesi dihapus demi keamanan)

-- --------------------------------------------------------

--
-- Table structure for table `products`
--

CREATE TABLE `products` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `category_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `image` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `products`
--

INSERT INTO `products` (`id`, `category_id`, `name`, `description`, `image`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Basreng Balok', 'Basreng potongan balok panjang, renyah di luar, gurih sampai ke dalam. Digoreng kering dan dibumbui.', '/media/foto-1.jpg', 1, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(2, 1, 'Basreng Bulat', 'Basreng irisan bulat tipis, garing, mudah dikunyah dan cocok untuk semua umur.', '/media/foto-2.jpg', 1, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(3, 2, 'Keripik Pangsit', 'Keripik pangsit garing dengan bumbu gurih. Teman ngemil paling pas.', '/media/pangsit-1.jpg', 1, '2026-11-22 16:52:32', '2026-11-22 16:52:32');

-- --------------------------------------------------------

--
-- Table structure for table `product_sizes`
--

CREATE TABLE `product_sizes` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `product_id` bigint(20) UNSIGNED NOT NULL,
  `label` varchar(30) NOT NULL,
  `price` int(10) UNSIGNED NOT NULL,
  `stock` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `product_sizes`
--

INSERT INTO `product_sizes` (`id`, `product_id`, `label`, `price`, `stock`, `created_at`, `updated_at`) VALUES
(1, 1, 'Pack 5K', 5000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(2, 1, 'Pack 10K', 10000, 98, '2026-11-22 16:52:32', '2026-11-28 14:46:47'),
(3, 1, '1/2 Kg', 45000, 99, '2026-11-22 16:52:32', '2026-11-28 14:44:11'),
(4, 1, '1 Kg', 90000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(5, 2, 'Pack 5K', 5000, 99, '2026-11-22 16:52:32', '2026-11-28 14:44:11'),
(6, 2, 'Pack 10K', 10000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(7, 2, '1/2 Kg', 45000, 99, '2026-11-22 16:52:32', '2026-11-28 14:46:47'),
(8, 2, '1 Kg', 90000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(9, 3, 'Pack 5K', 5000, 99, '2026-11-22 16:52:32', '2026-11-28 14:44:11'),
(10, 3, 'Pack 10K', 10000, 98, '2026-11-22 16:52:32', '2026-11-28 14:46:47'),
(11, 3, '1/2 Kg', 45000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(12, 3, '1 Kg', 90000, 100, '2026-11-22 16:52:32', '2026-11-22 16:52:32');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `role` enum('admin','customer') NOT NULL DEFAULT 'customer',
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `password` varchar(255) NOT NULL,
  `remember_token` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `email`, `phone`, `role`, `email_verified_at`, `password`, `remember_token`, `created_at`, `updated_at`) VALUES
(1, 'Admin Ibu A3', 'admin@basrengibua3.com', '085267567133', 'admin', NULL, '$2y$10$7RG/.Lh.FqWA3vjqrxf74u9jhrmgvaaSxjo17CR0KKUDuWrqP8lxe', NULL, '2026-11-22 16:52:32', '2026-11-22 16:52:32'),
(2, 'azka syamil', 'azkasya@gmail.com', '0895321381120', 'customer', NULL, '$2b$10$H3R8YM407ifbukqjdNbbW.3D6imZs6ARZzrTzwJJg.09kukeuWtHO', NULL, '2026-11-28 14:36:55', '2026-11-28 14:36:55'),
(3, 'dwi anjelia', 'dwianjel@gmail.com', '08136049024', 'customer', NULL, '$2b$10$K5S76oIjclbdfxXV5K/OIOostrYNuApw5AIA4lu6nLkxJBcva7HrS', NULL, '2026-11-28 14:38:20', '2026-11-28 14:38:20');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `carts`
--
ALTER TABLE `carts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_id` (`user_id`);

--
-- Indexes for table `cart_items`
--
ALTER TABLE `cart_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_cart_item` (`cart_id`,`product_size_id`,`flavor`),
  ADD KEY `fk_ci_size` (`product_size_id`);

--
-- Indexes for table `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `slug` (`slug`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`),
  ADD KEY `fk_orders_user` (`user_id`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_oi_order` (`order_id`),
  ADD KEY `fk_oi_size` (`product_size_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `order_id` (`order_id`);

--
-- Indexes for table `personal_access_tokens`
--
ALTER TABLE `personal_access_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token` (`token`),
  ADD KEY `pat_tokenable` (`tokenable_type`,`tokenable_id`),
  ADD KEY `pat_expires` (`expires_at`);

--
-- Indexes for table `products`
--
ALTER TABLE `products`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_products_cat` (`category_id`);

--
-- Indexes for table `product_sizes`
--
ALTER TABLE `product_sizes`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_sizes_prod` (`product_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `carts`
--
ALTER TABLE `carts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `cart_items`
--
ALTER TABLE `cart_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `categories`
--
ALTER TABLE `categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `order_items`
--
ALTER TABLE `order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `personal_access_tokens`
--
ALTER TABLE `personal_access_tokens`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `products`
--
ALTER TABLE `products`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `product_sizes`
--
ALTER TABLE `product_sizes`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `carts`
--
ALTER TABLE `carts`
  ADD CONSTRAINT `fk_carts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `cart_items`
--
ALTER TABLE `cart_items`
  ADD CONSTRAINT `fk_ci_cart` FOREIGN KEY (`cart_id`) REFERENCES `carts` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ci_size` FOREIGN KEY (`product_size_id`) REFERENCES `product_sizes` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `fk_oi_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_oi_size` FOREIGN KEY (`product_size_id`) REFERENCES `product_sizes` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `fk_pay_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `products`
--
ALTER TABLE `products`
  ADD CONSTRAINT `fk_products_cat` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `product_sizes`
--
ALTER TABLE `product_sizes`
  ADD CONSTRAINT `fk_sizes_prod` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
