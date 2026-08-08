import { Router, Request, Response, NextFunction } from 'express';
import { authenticateJWT } from '../middleware/auth';
import { notificationService } from '../services/notificationService';

const router = Router();

router.use(authenticateJWT);

router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
    const list = await notificationService.getNotifications(req.user.id, req.user.role);
    
    // Format response to match frontend Expectations
    const notifications = list.map((n: any) => ({
      id: n.id,
      recipientRole: n.recipient_role.toLowerCase(),
      recipientId: n.recipient_id || undefined,
      title: n.title,
      message: n.message,
      timestamp: n.created_at,
      isRead: !!n.is_read,
      category: n.category,
    }));

    res.status(200).json({
      success: true,
      notifications,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
    const success = await notificationService.markAsRead(req.params.id, req.user.id);
    if (!success) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    res.status(200).json({ success: true, message: 'Notification marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
    await notificationService.markAllAsRead(req.user.id, req.user.role);
    res.status(200).json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

export default router;
