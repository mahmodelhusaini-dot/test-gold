import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import profileRouter from "./profile";
import stakingRouter from "./staking";
import transactionsRouter from "./transactions";
import referralsRouter from "./referrals";
import notificationsRouter from "./notifications";
import settingsRouter from "./settings";
import adminRouter from "./admin";
import messagesRouter from "./messages";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/profile", profileRouter);
router.use(stakingRouter);
router.use(transactionsRouter);
router.use(referralsRouter);
router.use(notificationsRouter);
router.use(settingsRouter);
router.use(adminRouter);
router.use(messagesRouter);

export default router;
