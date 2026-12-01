import { NGTOServerModelLookup } from "@common/assets/minecraft/scripts/ngtobuilder2/NGTOServerModelLookup";
import { ItemMiniature } from "jp.ngt.mcte.item";
import { TileEntityLargeRailSectionCore } from "jp.kaiz.kaizpatch.rtm.rail";
import { NGTObject, TileEntityPlaceable } from "jp.ngt.ngtlib.block";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { RailMap, RailMapBasic, RailPosition } from "jp.ngt.rtm.rail.util";
import { NBTTagCompound } from "net.minecraft.nbt";
import { ResourceLocation } from "net.minecraft.util";

export class RTMApiCompat {
	static usesMountedToolHost(): boolean {
		return true;
	}
	static getToolModel(entity: unknown): string {
		return (
			entity as jp.ngt.rtm.entity.vehicle.EntityVehicle
		).getModelName();
	}
	static switchToolModel(entity: unknown, model: string): boolean {
		const vehicle = entity as jp.ngt.rtm.entity.vehicle.EntityVehicle;
		if (
			!NGTOServerModelLookup.hasModel(
				vehicle,
				vehicle.getModelType(),
				model,
			)
		)
			return false;
		vehicle.setModelName(model);
		vehicle.getModelSet();
		return true;
	}


	static isSectionRailCore(core: TileEntityLargeRailCore): boolean {
		return core instanceof TileEntityLargeRailSectionCore;
	}

	static getSectionRailPositions(
		core: TileEntityLargeRailCore,
	): JavaObjectArray<RailPosition> | null {
		return core instanceof TileEntityLargeRailSectionCore &&
			core.isRailSection()
			? core.getLogicalRailPositions()
			: null;
	}

	static createLogicalRailMap(
		start: RailPosition,
		end: RailPosition,
		version?: number,
	): RailMap {
		return new RailMapBasic(
			start,
			end,
			typeof version === "number"
				? version
				: RailMapBasic.fixRTMRailMapVersionCurrent,
		);
	}

	static createResourceLocation(
		domain: string,
		path: string,
	): ResourceLocation {
		return new ResourceLocation(domain, path);
	}

	static getRailPitch(
		railMap: RailMap,
		split: number,
		index: number,
	): number {
		return railMap.getRailPitch(split, index);
	}

	static getRailYaw(railMap: RailMap, split: number, index: number): number {
		return railMap.getRailYaw(split, index);
	}

	static getCant(railMap: RailMap, split: number, index: number): number {
		return railMap.getCant(split, index);
	}

	static getHorizontalAnchorYaw(rp: RailPosition): number {
		return rp.anchorYaw;
	}

	static getHorizontalAnchorLength(rp: RailPosition): number {
		return rp.anchorLengthHorizontal;
	}

	static getRPAnchorPitch(rp: RailPosition): number {
		return rp.anchorPitch;
	}

	static setOffset(
		tileEntity: TileEntityPlaceable,
		x: number,
		y: number,
		z: number,
		sync: boolean,
	): void {
		tileEntity.setOffset(x, y, z, sync);
	}

	static getNGTObjectFromItemNBT(nbt: NBTTagCompound): NGTObject | null {
		return ItemMiniature.getNGTObject(nbt);
	}
}
