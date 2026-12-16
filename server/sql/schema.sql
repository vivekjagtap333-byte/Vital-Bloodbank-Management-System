-- Non-destructive base schema for VitalFlow Blood Bank Management System.
-- Safe to run on an empty database before running `npm run migrate`.
-- Do NOT use DROP DATABASE here.

CREATE TABLE IF NOT EXISTS donor (
  donor_id INT UNSIGNED PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age INT NOT NULL,
  blood_group VARCHAR(5) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  city VARCHAR(50) NOT NULL,
  email VARCHAR(100) NULL
);

CREATE TABLE IF NOT EXISTS hospital (
  hospital_id INT UNSIGNED PRIMARY KEY,
  Address VARCHAR(120) NOT NULL,
  city VARCHAR(30) NOT NULL,
  phone VARCHAR(15) NULL
);

CREATE TABLE IF NOT EXISTS recipient (
  recipient_id INT UNSIGNED PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  age INT NOT NULL,
  blood_group VARCHAR(5) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  city VARCHAR(50) NOT NULL,
  gender VARCHAR(20) NOT NULL,
  hospital_id INT UNSIGNED NOT NULL,
  CONSTRAINT recipient_hospital_fk FOREIGN KEY (hospital_id) REFERENCES hospital(hospital_id)
);

CREATE TABLE IF NOT EXISTS blood_bank (
  bank_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bank_name VARCHAR(100) NOT NULL,
  city VARCHAR(50) NOT NULL,
  email VARCHAR(100) NULL
);

CREATE TABLE IF NOT EXISTS blood_stock (
  stock_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  blood_group VARCHAR(5) NOT NULL,
  component_type VARCHAR(30) NOT NULL,
  units_available INT UNSIGNED NOT NULL DEFAULT 0,
  bank_id INT UNSIGNED NOT NULL,
  collection_date DATE NULL,
  expiry_date DATE NULL,
  CONSTRAINT blood_stock_bank_fk FOREIGN KEY (bank_id) REFERENCES blood_bank(bank_id)
);

CREATE TABLE IF NOT EXISTS blood_donation (
  donation_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  donor_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  donation_date DATE NOT NULL,
  blood_group VARCHAR(5) NOT NULL,
  quantity INT NOT NULL,
  hemoglobin_level INT NOT NULL,
  donation_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  CONSTRAINT blood_donation_donor_fk FOREIGN KEY (donor_id) REFERENCES donor(donor_id),
  CONSTRAINT blood_donation_bank_fk FOREIGN KEY (bank_id) REFERENCES blood_bank(bank_id)
);

CREATE TABLE IF NOT EXISTS blood_request (
  request_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recipient_id INT UNSIGNED NOT NULL,
  hospital_id INT UNSIGNED NOT NULL,
  blood_group VARCHAR(5) NOT NULL,
  request_date DATE NOT NULL,
  priority VARCHAR(10) NOT NULL,
  request_status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  CONSTRAINT blood_request_recipient_fk FOREIGN KEY (recipient_id) REFERENCES recipient(recipient_id),
  CONSTRAINT blood_request_hospital_fk FOREIGN KEY (hospital_id) REFERENCES hospital(hospital_id)
);

CREATE TABLE IF NOT EXISTS appointment (
  appointment_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  donor_id INT UNSIGNED NOT NULL,
  bank_id INT UNSIGNED NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time TIME NOT NULL,
  purpose VARCHAR(50) NOT NULL,
  appointment_status VARCHAR(20) NOT NULL DEFAULT 'Scheduled',
  CONSTRAINT appointment_donor_fk FOREIGN KEY (donor_id) REFERENCES donor(donor_id),
  CONSTRAINT appointment_bank_fk FOREIGN KEY (bank_id) REFERENCES blood_bank(bank_id)
);
