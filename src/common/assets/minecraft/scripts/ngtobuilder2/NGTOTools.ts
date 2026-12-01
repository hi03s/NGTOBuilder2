import { DataMap } from "jp.ngt.rtm.modelpack.state";
import { NGTOBuilderUtil } from "../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil";

// Adapted from SRBXTools; construct Japanese labels at runtime for AE includes.
export function toolText(hex: string): string {
	return String.fromCharCode.apply(
		null,
		hex.split(" ").map((unit) => parseInt(unit, 16)),
	);
}
const tools = [
	{
		name: toolText("5730 9762 8a2d 7f6e"),
		model: "NGTOBuilder2_Flat",
		icon: "liner/icon_flat.png",
	},
	{
		name: toolText("30e9 30a4 30f3 8a2d 7f6e"),
		model: "NGTOBuilder2_Liner",
		icon: "liner/icon_liner.png",
	},
	{
		name: toolText("8a08 6e2c"),
		model: "NGTOBuilder2_Measure",
		icon: "measure/icon_measure.png",
	},
	{
		name: toolText("30d7 30ed 30c3 30d7 8a2d 7f6e"),
		model: "NGTOBuilder2_Prop",
		icon: "prop/icon_prop.png",
	},
	{
		name: toolText("30d7 30ed 30c3 30d7 914d 5217"),
		model: "NGTOBuilder2_PropPattern",
		icon: "prop/icon_prop_pattern.png",
	},
	{
		name: toolText("30ef 30a4 30e4 30fc 8a2d 7f6e"),
		model: "NGTOBuilder2_Wire",
		icon: "wire/icon_wire.png",
	},
	{
		name: toolText("5c71 8108 751f 6210"),
		model: "NGTOBuilder2_Yama",
		icon: "liner/icon_yama.png",
	},
	{
		name: toolText("8349 6728 30d6 30e9 30b7"),
		model: "NGTOBuilder2_Plants",
		icon: "brush/icon_plants.png",
	},
	{
		name: toolText("7a4d 96ea 30d6 30e9 30b7"),
		model: "NGTOBuilder2_Snowfall",
		icon: "brush/icon_snowfall.png",
	},
	{
		name: toolText("30d3 30fc 30e0 8a2d 7f6e"),
		model: "NGTOBuilder2_Wire_Beam",
		icon: "wire/icon_wire_beam.png",
	},
	{
		name: toolText("67b6 7dda 8a2d 7f6e"),
		model: "NGTOBuilder2_Wire_Catenary",
		icon: "wire/icon_wire_catenary.png",
	},
];
export const NGTO_TOOLS = tools;
export function toolIndex(model: string): number {
	model = String(model);
	for (let i = 0; i < tools.length; i++)
		if (tools[i].model === model) return i;
	return -1;
}

export function wheelLayout(
	width: number,
	height: number,
): { outer: number; inner: number; label: number } {
	const outer = Math.max(48, Math.min(132, width / 2 - 12, height / 2 - 24));
	return { outer, inner: outer * 0.32, label: outer * 0.72 };
}

export function wheelIndex(
	dx: number,
	dy: number,
	current: number,
	inner: number = 32,
): number {
	if (dx * dx + dy * dy <= inner * inner) return current;
	const angle = Math.atan2(dx, -dy);
	const count = tools.length;
	return (Math.round(angle / ((Math.PI * 2) / count)) + count) % count;
}

/** Brush request strings persist after completion; only unacknowledged IDs are busy. */
export function isToolBusy(data: DataMap): boolean {
	if (
		data.getBoolean("isBuilding") ||
		data.getBoolean("isUndo") ||
		data.getString("sendData")
	)
		return true;
	const requests = [
		["brushRequest", "lastProcessedBrushRequestId"],
		["snowfallRequest", "lastSnowfallRequestId"],
	];
	for (let i = 0; i < requests.length; i++) {
		const request = NGTOBuilderUtil.getJsonData<{ id: number }>(
			data,
			requests[i][0],
		);
		if (request && request.id !== data.getInt(requests[i][1])) return true;
	}
	return false;
}
