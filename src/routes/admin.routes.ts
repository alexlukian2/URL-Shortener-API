import { Router } from 'express';
import { getAllLinks, deactivateLink } from '../controllers/admin.controller';
import { authenticate, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate, requireAdmin);

/**
 * @swagger
 * /admin/links:
 *   get:
 *     summary: Get all links (Admin only)
 *     tags: [Admin]
 *     parameters:
 *       - in: query
 *         name: userId
 *         schema:
 *           type: string
 *         description: Filter by user ID
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *         description: Filter by active status
 *     responses:
 *       200:
 *         description: List of links
 *       403:
 *         description: Forbidden
 */
router.get('/links', getAllLinks);

/**
 * @swagger
 * /admin/links/{id}/deactivate:
 *   post:
 *     summary: Deactivate a link (Admin only)
 *     tags: [Admin]
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: Link ID
 *     responses:
 *       200:
 *         description: Link deactivated successfully
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found
 */
router.post('/links/:id/deactivate', deactivateLink);

export default router;
