import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { EntityPlayer } from "net.minecraft.entity.player";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompat";
import { NGTOBuilderUtil } from "../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil";
import { toolIndex, isToolBusy, toolText } from "./NGTOTools";

/** Server-side model handoff, adapted from SRBXToolSwitchServer. */
export class NGTOToolSwitchServer {
	static restoreHost(entity: EntityVehicle): EntityPlayer | null {
		const data = entity.getResourceState().getDataMap();
		const pending = String(data.getString("ngtoToolSwitchHost"));
		if (!pending) return null;
		data.setString("ngtoToolSwitchHost", "", 1);
		if (
			data.getBoolean("isEndEdit") ||
			pending !== String(data.getString("hostPlayerEntityId")) ||
			!isFinite(Number(pending)) ||
			String(Number(pending)) !== pending ||
			Number(pending) < 0
		)
			return null;
		const host = RTMApiCompat.getWorld(entity).getEntityByID(
			Number(pending),
		);
		if (!(host instanceof EntityPlayer) || host.isDead) return null;
		const riding = RTMApiCompat.getRidingEntity(entity);
		if (
			RTMApiCompat.usesMountedToolHost()
				? !riding || riding.getEntityId() !== host.getEntityId()
				: riding && riding.getEntityId() !== host.getEntityId()
		)
			return null;
		return host;
	}

	static update(entity: EntityVehicle, host: EntityPlayer): boolean {
		const data = entity.getResourceState().getDataMap();
		if (!data.getString("ngtoToolSwitchRequest")) return false;
		const request = NGTOBuilderUtil.getJsonData<{ target: string }>(
			data,
			"ngtoToolSwitchRequest",
		);
		data.setString("ngtoToolSwitchRequest", "", 1);
		const target = request ? String(request.target) : "";
		const hostId = String(host.getEntityId());
		const riding = RTMApiCompat.getRidingEntity(entity);
		const ridingId = riding ? String(riding.getEntityId()) : "";
		let status = "invalid_tool";
		if (toolIndex(target) >= 0) {
			if (
				host.isDead ||
				data.getBoolean("isEndEdit") ||
				hostId !== String(data.getString("hostPlayerEntityId"))
			)
				status = "invalid_owner";
			else if (
				RTMApiCompat.usesMountedToolHost()
					? ridingId !== hostId
					: !!riding && ridingId !== hostId
			)
				status = "invalid_mount";
			else if (isToolBusy(data)) status = "busy";
			else if (target === RTMApiCompat.getToolModel(entity))
				status = "unchanged";
			else {
				try {
					data.setString("ngtoToolSwitchHost", hostId, 1);
					data.setBoolean("ngtoWheelInputBlocked", true, 1);
					status = RTMApiCompat.switchToolModel(entity, target)
						? "ok"
						: "missing_model";
				} catch (error) {
					status = "internal_error";
					NGTLog.debug(
						`[NGTO Builder2 wheel] switch failed: ${String(error)}`,
					);
				}
				if (status === "ok") {
					// Completed brush requests stay in the DataMap; do not replay them
					// when that brush's server script initializes again.
					data.setString("brushRequest", "", 1);
					data.setString("snowfallRequest", "", 1);
					data.setBoolean("isInitializedServer", false, 1);
					data.setBoolean("isInitializedBuild", false, 1);
					data.setBoolean("showHelpMessage", false, 1);
				} else data.setString("ngtoToolSwitchHost", "", 1);
			}
		}
		data.setString("ngtoToolSwitchResult", status, 1);
		if (status !== "ok" && status !== "unchanged")
			RTMApiCompat.sendChatMessage(
				host,
				toolText(
					"5b 4e 47 54 4f 20 42 75 69 6c 64 65 72 32 5d 20 30c4 30fc 30eb 3092 5207 308a 66ff 3048 3089 308c 307e 305b 3093",
				) +
					" (" +
					status +
					")",
			);
		return status === "ok";
	}
}
