import { Router } from 'express';
import * as assetController from '../controllers/assetController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { uploadMultiFiles } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/', assetController.listAssets);
router.post('/upload', uploadMultiFiles, assetController.uploadAssets);
router.get('/:assetId/download', assetController.downloadAsset);
router.delete('/:assetId', assetController.deleteAsset);

export default router;

