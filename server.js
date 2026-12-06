import "dotenv/config";
import { app } from "./src/app.js";
import { connectDB } from "./src/config/db.js";
try {
  await connectDB();
} catch {
  console.error(
    "MongoDB connection failed. Check MONGODB_URI, database access, and network settings.",
  );
  process.exit(1);
}
const port = Number(process.env.PORT) || 5000;
app.listen(port, () =>
  console.log(`ViArena API listening on http://localhost:${port}`),
);
