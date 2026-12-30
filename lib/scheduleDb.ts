import "server-only";
import { all } from "./db";
import { today } from "./notify";

export type Unplanned = { id: number; team_id: number; team: string; title: string; kind: string; due: string };

/** 내는 날이 남았는데 일정을 아직 안 넣은 보고서. teamId 를 주면 그 모둠만, 아니면 내 모둠 전부 */
export function unplanned(teamId: number, me?: number): Unplanned[] {
  return all<Unplanned>(
    `SELECT d.id, d.team_id, t.name team, d.title, d.kind, d.due FROM docs d JOIN teams t ON t.id = d.team_id
     WHERE d.deleted_at IS NULL AND d.due IS NOT NULL AND d.due >= ?1
       AND (?2 > 0 AND d.team_id = ?2 OR ?2 = 0 AND d.team_id IN (SELECT team_id FROM team_members WHERE user_id = ?3 AND role != 'teacher'))
       AND NOT EXISTS (SELECT 1 FROM tasks k WHERE k.plan_doc = d.id)
     ORDER BY d.due, d.id LIMIT 10`,
    today(), teamId, me ?? 0,
  );
}
