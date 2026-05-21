import { Router } from 'express';
import { createLink, getAnalytics, redirectLink } from '../controllers/link.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createLinkSchema } from '../schemas/link.schema';

const router = Router();

/**
 * @swagger
 * /links:
 *   post:
 *     summary: Create a short link
 *     tags: [Links]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [originalUrl]
 *             properties:
 *               originalUrl:
 *                 type: string
 *                 example: https://google.com
 *               customSlug:
 *                 type: string
 *                 example: my-google
 *               isOneTime:
 *                 type: boolean
 *                 example: false
 *               expiresAt:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Link created successfully
 *       400:
 *         description: Validation error / Slug in use / Limit reached
 *       401:
 *         description: Unauthorized
 */
router.post('/', authenticate, validate(createLinkSchema), createLink);

/**
 * @swagger
 * /links/{id}/analytics:
 *   get:
 *     summary: Get link analytics
 *     tags: [Links]
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: Link ID
 *     responses:
 *       200:
 *         description: Analytics data
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found
 */
router.get('/:id/analytics', authenticate, getAnalytics);

/**
 * @swagger
 * /{slug}:
 *   get:
 *     summary: Redirect to original URL
 *     tags: [Redirect]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: slug
 *         schema:
 *           type: string
 *         required: true
 *         description: Short link slug
 *     responses:
 *       302:
 *         description: Redirect to original URL
 *       404:
 *         description: Not found
 *       410:
 *         description: Gone (Deactivated or expired)
 */
export const redirectRouter = Router();
redirectRouter.get('/:slug', redirectLink);

export default router;
