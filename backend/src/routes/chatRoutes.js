import { Router } from 'express';
import * as chatController from '../controllers/chatController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { isValidEmail, validateRequest } from '../middleware/validateMiddleware.js';

const router = Router();

const validateCreateGroup = validateRequest((req) => {
  const errors = [];
  const { room_name } = req.body || {};
  if (typeof room_name !== 'string' || room_name.trim().length < 2) {
    errors.push({ field: 'room_name', message: 'Nama grup minimal 2 karakter.' });
  }
  return errors;
});

const validateOpenDm = validateRequest((req) => {
  const errors = [];
  const { partner_email } = req.body || {};
  if (!isValidEmail(partner_email)) {
    errors.push({
      field: 'partner_email',
      message: 'partner_email wajib berupa email valid.',
    });
  }
  return errors;
});

const validateSendMessage = validateRequest((req) => {
  const errors = [];
  const { body_text } = req.body || {};
  if (typeof body_text !== 'string' || !body_text.trim()) {
    errors.push({ field: 'body_text', message: 'Isi pesan wajib diisi.' });
  }
  return errors;
});

router.use(authenticateToken);

router.get('/rooms', chatController.listRooms);
router.post('/groups', validateCreateGroup, chatController.createGroup);
router.post('/dm', validateOpenDm, chatController.openOrCreateDm);
router.get('/rooms/:roomId/messages', chatController.getRoomMessages);
router.post('/rooms/:roomId/messages', validateSendMessage, chatController.sendMessage);
router.post('/rooms/:roomId/read', chatController.markRoomRead);

export default router;

