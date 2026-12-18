import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import optionRoutes from './optionRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import contentRoutes from './contentRoutes.js';
import pipelineRoutes from './pipelineRoutes.js';
import assetRoutes from './assetRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import chatRoutes from './chatRoutes.js';
import reportRoutes from './reportRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/options', optionRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/contents', contentRoutes);
router.use('/pipeline', pipelineRoutes);
router.use('/assets', assetRoutes);
router.use('/notifications', notificationRoutes);
router.use('/chat', chatRoutes);
router.use('/reports', reportRoutes);

export default router;
