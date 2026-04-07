import { Router } from "express";
import { supabase } from "../lib/supabase";
import { getUserFromToken } from "./profile";

const router = Router();

router.get("/notifications", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      const notifications: unknown[] = [];
      return res.json(notifications);
    }

    const notifications = (data || []).map((n) => ({
      id: n.id,
      userId: n.user_id,
      title: n.title,
      message: n.message,
      isRead: n.is_read,
      type: n.type || "info",
      createdAt: n.created_at,
    }));

    return res.json(notifications);
  } catch (err) {
    req.log.error({ err }, "Get notifications error");
    return res.json([]);
  }
});

router.post("/notifications/:id/read", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { id } = req.params;

  try {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", userId);

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Mark notification read error");
    return res.json({ success: true });
  }
});

export default router;
