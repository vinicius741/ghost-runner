import { Router, Request, Response, NextFunction } from 'express';
import * as infoGatheringController from '../controllers/infoGathering';

const router = Router();

const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
};

// Expired entries are filtered out by the controller.
router.get('/info-gathering', asyncHandler(async (req, res) => {
  await infoGatheringController.getInfoGatheringData(req, res);
}));

router.delete('/info-gathering/:taskName', asyncHandler(async (req, res) => {
  await infoGatheringController.clearTaskResult(req, res);
}));

router.delete('/info-gathering', asyncHandler(async (req, res) => {
  await infoGatheringController.clearAllResults(req, res);
}));

export default router;
