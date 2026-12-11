import { Router } from 'express';
import multer from 'multer';
import { BackupController } from './backup.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router = Router();
const controller = new BackupController();
const uploadBackup = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
});

// Secure backup routes
router.use(authenticate);

router.get('/export', controller.exportBackup);
router.get('/export-zip', controller.exportBackupZip);
router.post('/import', uploadBackup.single('file'), controller.importBackup);

export default router;
