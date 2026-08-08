-- Create Graduate Outcomes Database V2
CREATE DATABASE IF NOT EXISTS graduate_outcomes;
USE graduate_outcomes;

-- Disable foreign key checks during drops
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS refresh_tokens;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS verification_logs;
DROP TABLE IF EXISTS higher_studies;
DROP TABLE IF EXISTS publications;
DROP TABLE IF EXISTS internships;
DROP TABLE IF EXISTS placements;
DROP TABLE IF EXISTS certificates;
DROP TABLE IF EXISTS achievement_go_mapping;
DROP TABLE IF EXISTS achievements;
DROP TABLE IF EXISTS graduate_outcomes;
DROP TABLE IF EXISTS faculty;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS profile_photos;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS departments;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Departments Table
CREATE TABLE departments (
    id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    degree VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Users Table
CREATE TABLE users (
    id VARCHAR(36) PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('Student', 'Faculty', 'HOD', 'Admin') NOT NULL,
    phone VARCHAR(20),
    phone_verified BOOLEAN DEFAULT FALSE,
    email_verified BOOLEAN DEFAULT FALSE,
    otp_code VARCHAR(10),
    otp_expiry TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_email (email)
) ENGINE=InnoDB;

-- 3. Profile Photos Table
CREATE TABLE profile_photos (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) UNIQUE NOT NULL,
    url VARCHAR(500) NOT NULL,
    public_id VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Students Table
CREATE TABLE students (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) UNIQUE NOT NULL,
    registration_no VARCHAR(30) UNIQUE NOT NULL,
    department_id VARCHAR(36) NOT NULL,
    program VARCHAR(100) NOT NULL,
    batch VARCHAR(20) NOT NULL,
    grad_year INT NOT NULL,
    cgpa DECIMAL(3,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id),
    INDEX idx_student_reg (registration_no),
    INDEX idx_student_dept (department_id)
) ENGINE=InnoDB;

-- 5. Faculty Table
CREATE TABLE faculty (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) UNIQUE NOT NULL,
    department_id VARCHAR(36) NOT NULL,
    designation VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id),
    INDEX idx_faculty_dept (department_id)
) ENGINE=InnoDB;

-- 6. Graduate Outcomes Table
CREATE TABLE graduate_outcomes (
    id VARCHAR(36) PRIMARY KEY,
    go_code VARCHAR(10) UNIQUE NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT,
    threshold DECIMAL(5,2) DEFAULT 70.00
) ENGINE=InnoDB;

-- 7. Achievements Table
CREATE TABLE achievements (
    id VARCHAR(36) PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    category ENUM('certification', 'internship', 'placement', 'publication', 'higher_studies') NOT NULL,
    title VARCHAR(255) NOT NULL,
    issuer VARCHAR(255) NOT NULL,
    date DATE NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size VARCHAR(50) NOT NULL,
    status ENUM('Pending', 'Faculty Review', 'Approved', 'Rejected', 'Published') DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    INDEX idx_achievement_student (student_id),
    INDEX idx_achievement_category (category),
    INDEX idx_achievement_status (status)
) ENGINE=InnoDB;

-- 8. Achievement GO Mapping Table
CREATE TABLE achievement_go_mapping (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) NOT NULL,
    go_id VARCHAR(36) NOT NULL,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    FOREIGN KEY (go_id) REFERENCES graduate_outcomes(id) ON DELETE CASCADE,
    UNIQUE KEY uq_ach_go (achievement_id, go_id)
) ENGINE=InnoDB;

-- 9. Certificates Table
CREATE TABLE certificates (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) UNIQUE NOT NULL,
    certification_name VARCHAR(255) NOT NULL,
    credential_id VARCHAR(100),
    expiry_date DATE,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 10. Placements Table
CREATE TABLE placements (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) UNIQUE NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    package_lpa DECIMAL(5,2) NOT NULL,
    role VARCHAR(100) NOT NULL,
    offer_letter_date DATE,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    INDEX idx_placement_company (company_name)
) ENGINE=InnoDB;

-- 11. Internships Table
CREATE TABLE internships (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) UNIQUE NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    duration_months INT NOT NULL,
    stipend DECIMAL(10,2),
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    INDEX idx_internship_company (company_name)
) ENGINE=InnoDB;

-- 12. Publications Table
CREATE TABLE publications (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) UNIQUE NOT NULL,
    journal_name VARCHAR(255) NOT NULL,
    doi VARCHAR(100),
    author_list TEXT NOT NULL,
    publication_date DATE,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    INDEX idx_publication_journal (journal_name)
) ENGINE=InnoDB;

-- 13. Higher Studies Table
CREATE TABLE higher_studies (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) UNIQUE NOT NULL,
    university_name VARCHAR(255) NOT NULL,
    degree_program VARCHAR(100) NOT NULL,
    admission_letter_date DATE,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 14. Verification Logs Table
CREATE TABLE verification_logs (
    id VARCHAR(36) PRIMARY KEY,
    achievement_id VARCHAR(36) NOT NULL,
    faculty_id VARCHAR(36) NOT NULL,
    action ENUM('Approved', 'Rejected', 'Published') NOT NULL,
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
    FOREIGN KEY (faculty_id) REFERENCES faculty(id),
    INDEX idx_verification_ach (achievement_id)
) ENGINE=InnoDB;

-- 15. Notifications Table
CREATE TABLE notifications (
    id VARCHAR(36) PRIMARY KEY,
    recipient_id VARCHAR(36) NULL,
    recipient_role ENUM('Student', 'Faculty', 'HOD', 'Admin', 'all') NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    category ENUM('verification', 'announcement', 'system') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_notification_recipient (recipient_id),
    INDEX idx_notification_role (recipient_role)
) ENGINE=InnoDB;

-- 16. Audit Logs Table
CREATE TABLE audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NULL,
    user_name VARCHAR(100) NOT NULL,
    role VARCHAR(50) NOT NULL,
    action TEXT NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 17. Sessions Table
CREATE TABLE sessions (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    ip_address VARCHAR(45),
    user_agent VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 18. Refresh Tokens Table
CREATE TABLE refresh_tokens (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    token VARCHAR(500) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_rt_token (token(255))
) ENGINE=InnoDB;

-- Insert Graduate Outcomes (GO-1 to GO-4 ONLY)
INSERT INTO graduate_outcomes (id, go_code, title, description, threshold) VALUES
('go-uuid-1', 'GO-1', 'Engineering Knowledge', 'Apply engineering principles to solve complex, real-world problems.', 70.00),
('go-uuid-2', 'GO-2', 'Professional Ethics', 'Demonstrate integrity and ethical responsibility in professional practice.', 75.00),
('go-uuid-3', 'GO-3', 'Industry Placement', 'Secure employment or pursue higher studies upon graduation.', 80.00),
('go-uuid-4', 'GO-4', 'Research & Innovation', 'Contribute to knowledge through publications, patents, or innovative projects.', 65.00);

-- Insert Default Departments
INSERT INTO departments (id, name, code, degree, created_at) VALUES
('dept-uuid-cse', 'Computer Science and Engineering', 'CSE', 'B.Tech', CURRENT_TIMESTAMP),
('dept-uuid-ece', 'Electronics and Communication Engineering', 'ECE', 'B.Tech', CURRENT_TIMESTAMP),
('dept-uuid-me', 'Mechanical Engineering', 'ME', 'B.Tech', CURRENT_TIMESTAMP);
