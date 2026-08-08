import { Request, Response, NextFunction } from 'express';
import { validationResult, body, param } from 'express-validator';

export const validateRequest = (req: Request, res: Response, next: NextFunction): any => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMsgs = errors.array().map(e => e.msg).join(' ');
    return res.status(400).json({
      success: false,
      message: errorMsgs || 'Validation failed.',
      errors: errors.array(),
    });
  }
  next();
};

export const authValidator = {
  login: [
    body('email').isEmail().withMessage('Please provide a valid email address.').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.'),
    body('role').isIn(['Student', 'Faculty', 'HOD', 'Admin', 'student', 'faculty', 'hod', 'admin']).withMessage('Invalid role specified.'),
    validateRequest,
  ],
  register: [
    body('fullName').trim().notEmpty().withMessage('Full name is required.').isLength({ max: 100 }),
    body('email').isEmail().withMessage('Please provide a valid email address.').normalizeEmail(),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long.'),
    body('role').isIn(['Student', 'Faculty', 'HOD', 'Admin']).withMessage('Invalid role specified.'),
    body('phone').optional().trim(),
    
    // Student specific inputs
    body('registrationNo').if(body('role').equals('Student')).notEmpty().withMessage('Registration number is required for students.'),
    body('departmentCode').if(body('role').isIn(['Student', 'Faculty'])).notEmpty().withMessage('Department code is required.'),
    body('program').if(body('role').equals('Student')).notEmpty().withMessage('Program is required for students.'),
    body('batch').if(body('role').equals('Student')).notEmpty().withMessage('Batch code is required for students.'),
    body('gradYear').if(body('role').equals('Student')).isInt({ min: 1900, max: 2100 }).withMessage('Graduation year must be a valid year.'),
    
    // Faculty specific inputs
    body('designation').if(body('role').equals('Faculty')).notEmpty().withMessage('Designation is required for faculty.'),
    validateRequest,
  ],
  forgotPassword: [
    body('email').isEmail().withMessage('Please provide a valid email.').normalizeEmail(),
    validateRequest,
  ],
  resetPassword: [
    body('email').isEmail().withMessage('Please provide a valid email.').normalizeEmail(),
    body('otp').isLength({ min: 6, max: 6 }).withMessage('OTP must be a 6 digit code.'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters.'),
    validateRequest,
  ],
  changePassword: [
    body('currentPassword').notEmpty().withMessage('Current password is required.'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters.'),
    validateRequest,
  ],
};

export const achievementValidator = {
  submit: [
    body('category')
      .isIn(['certification', 'internship', 'placement', 'publication', 'higher_studies'])
      .withMessage('Invalid achievement category.'),
    body('title').trim().notEmpty().withMessage('Title is required.'),
    body('issuer').trim().notEmpty().withMessage('Organization / Issuer / Company is required.'),
    body('date').notEmpty().withMessage('Please provide a valid date.'),
    body('goMapping')
      .custom((value) => {
        let arr = value;
        if (typeof value === 'string') {
          try {
            arr = JSON.parse(value);
          } catch {
            arr = [value];
          }
        }
        if (!Array.isArray(arr) || arr.length === 0) {
          throw new Error('At least one Graduate Outcome (e.g. GO-1) must be mapped.');
        }
        for (const item of arr) {
          if (!['GO-1', 'GO-2', 'GO-3', 'GO-4'].includes(item)) {
            throw new Error('Only standard Graduate Outcomes (GO-1, GO-2, GO-3, GO-4) are accepted.');
          }
        }
        return true;
      }),
    
    // Category Details verification
    body('certificationName').if(body('category').equals('certification')).notEmpty().withMessage('Certification name is required.'),
    body('companyName').if(body('category').isIn(['internship', 'placement'])).notEmpty().withMessage('Company name is required.'),
    body('packageLpa').if(body('category').equals('placement')).isFloat({ min: 0 }).withMessage('Package in LPA must be a valid number.'),
    body('durationMonths').if(body('category').equals('internship')).isInt({ min: 1 }).withMessage('Duration in months must be an integer.'),
    body('journalName').if(body('category').equals('publication')).notEmpty().withMessage('Journal name is required.'),
    body('authorList').if(body('category').equals('publication')).notEmpty().withMessage('Author list is required.'),
    body('universityName').if(body('category').equals('higher_studies')).notEmpty().withMessage('University name is required.'),
    body('degreeProgram').if(body('category').equals('higher_studies')).notEmpty().withMessage('Degree program name is required.'),
    validateRequest,
  ],
  verify: [
    param('id').isUUID().withMessage('Invalid achievement ID.'),
    body('action').isIn(['Approved', 'Rejected']).withMessage('Action must be Approved or Rejected.'),
    body('remarks').trim().notEmpty().withMessage('Remarks are required for verification action.'),
    validateRequest,
  ],
};

export const userManagementValidator = {
  createUser: [
    body('fullName').trim().notEmpty().withMessage('Full name is required.'),
    body('email').isEmail().withMessage('Valid email is required.').normalizeEmail(),
    body('role').isIn(['Student', 'Faculty', 'HOD', 'Admin']).withMessage('Valid role is required.'),
    body('departmentCode').notEmpty().withMessage('Department code is required.'),
    validateRequest,
  ],
  updateUser: [
    param('id').isUUID().withMessage('Invalid user ID.'),
    body('fullName').optional().trim().notEmpty().withMessage('Full name cannot be empty.'),
    body('phone').optional().trim(),
    body('role').optional().isIn(['Student', 'Faculty', 'HOD', 'Admin']),
    validateRequest,
  ],
};
