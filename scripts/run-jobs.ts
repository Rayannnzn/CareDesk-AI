// Runs due background jobs once, without the web server. Use: npm run jobs
import { prisma } from "@/server/db";
import { runJobs } from "@/server/jobs/handlers";

runJobs()
  .then((result) => console.log("Jobs:", result))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
