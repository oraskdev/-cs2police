import { z } from "zod";
import { requireUser } from "@/lib/session";
import { body, json, route } from "@/lib/http";
import { demoReportDraft } from "@/lib/demo/service";

export const POST = route<{id:string}>(async (req,{id})=>{
  const {user}=await requireUser();
  const {slot}=await body(req,z.object({slot:z.number().int().nonnegative()}).strict());
  return json(await demoReportDraft(user.id,id,slot),200,{"Cache-Control":"private, no-store"});
});
