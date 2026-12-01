import { NGTOToolSwitchServer } from "../NGTOToolSwitchServer";
import { BlockSet } from "jp.ngt.ngtlib.block";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ScriptExecuter } from "jp.ngt.rtm.modelpack";
import { WeakHashMap } from "java.util";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompat";
import {
	BlockBuilder,
	BlockSetPlacement,
} from "../../lib_hi03toolkit_1_0/lib_BlockBuilder";
import { ErrorLogger } from "../../lib_hi03toolkit_1_0/lib_ErrorLogger";
import { NGTOBuilderUtil } from "../../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil";
import { UndoManager } from "../../lib_hi03toolkit_1_0/lib_UndoManager";
import { RotatableBlockObjectMapper } from "../../lib_hi03toolkit_1_0/lib_RotatableBlockObjectMapper";
import {
	blockSetKey,
	createTallPlantsObject,
	createPlantsCandidates,
	getEraseGroundY,
	getPresetBlockKeys,
	getSurfaceY,
	getPlantsPresetById,
	getPlantsPresetSignature,
	isValidPlantsGround,
} from "./plants_common";

Version = "2.3.2";

export type BrushPlantsRequest = {
	id: number;
	action: "generate" | "erase";
	centerX: number;
	centerZ: number;
	radius: number;
	density: number;
	seed: number;
	presetId: string;
	presetSignature: string;
};

let builder: BlockBuilder;
const BUILD_LIMIT = 1000; // 20000 blocks/sec at 20 TPS
const DEFAULT_RADIUS = 16;
const DEFAULT_DENSITY = 10;
const BRUSH_SETTINGS_VERSION = 1;

function ensureBrushDefaults(entity: EntityVehicle): void {
	const dataMap = entity.getResourceState().getDataMap();
	if (dataMap.getInt("brushSettingsVersion") === BRUSH_SETTINGS_VERSION)
		return;
	dataMap.setInt("brushRadius", DEFAULT_RADIUS, 1);
	dataMap.setInt("brushDensity", DEFAULT_DENSITY, 1);
	dataMap.setInt("plantsPresetIndex", 0, 1);
	dataMap.setInt("brushSettingsVersion", BRUSH_SETTINGS_VERSION, 1);
}

function init(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	const dataMap = entity.getResourceState().getDataMap();
	ensureBrushDefaults(entity);
	if (dataMap.getBoolean("isInitializedServer")) return;
	dataMap.setBoolean("isInitializedServer", true, 1);
	builder = builderHashMap.get(entity);
	if (!builder) {
		builder = new BlockBuilder();
		builderHashMap.put(entity, builder);
	} else {
		builder.clear(entity);
	}
	dataMap.setInt("lastBrushRequestId", -1, 0);
	dataMap.setInt("lastProcessedBrushRequestId", -1, 1);
	dataMap.setBoolean("isBuilding", false, 1);
	dataMap.setString("plantsPresetSignature", getPlantsPresetSignature(), 1);
}

function appendAction(entity: EntityVehicle, action: BlockBuilder): number {
	const placements = action.get(entity);
	if (placements.length === 0) return 0;
	UndoManager.backupFromBlockBuilder(entity, action);
	const queued = builder.get(entity);
	for (let i = 0; i < placements.length; i++) queued.push(placements[i]);
	builder.set(entity, queued);
	return placements.length;
}

function placementKey(placement: BlockSetPlacement): string {
	return `${Math.floor(placement[1])},${Math.floor(placement[2])},${Math.floor(placement[3])}`;
}

function generatePlants(
	entity: EntityVehicle,
	request: BrushPlantsRequest,
): string | null {
	const preset = getPlantsPresetById(request.presetId);
	if (!preset) return "サーバー側に選択中の草木プリセットがありません";
	if (preset.ngtoList.length === 0)
		return "サーバー側で読み込み可能な草木データがありません";
	if (request.density <= 0) return "密度が0です";
	const world = RTMApiCompat.getWorld(entity);
	const action = new BlockBuilder();
	const reservedPositions: { [key: string]: boolean } = {};
	const candidates = createPlantsCandidates(
		request.centerX,
		request.centerZ,
		request.radius,
		request.density,
		request.seed,
		preset.ngtoList.length,
		preset.randomHeight,
	);
	if (candidates.length === 0)
		return "現在の半径と密度では生成候補が選ばれませんでした。密度を上げるか、配置を再抽選してください";
	for (let i = 0; i < candidates.length; i++) {
		const candidate = candidates[i];
		const ngto = preset.ngtoList[candidate.ngtoIndex];
		if (!ngto) continue;
		const plants = createTallPlantsObject(ngto, candidate.extraHeight);
		const centerX = Math.floor(ngto.xSize / 2) + 0.5;
		const centerZ = Math.floor(ngto.zSize / 2) + 0.5;
		plants.setPivot(centerX, 0.5, centerZ);
		plants.rotate(candidate.yaw, 0, 0);
		plants.movePivotToBaseXZ();
		RotatableBlockObjectMapper.toBlockCoordSelf(plants);
		const y = getSurfaceY(world, candidate.x, candidate.z);
		if (!isValidPlantsGround(world, candidate.x, y, candidate.z)) continue;
		const placements = RotatableBlockObjectMapper.toBlockPlacements(
			plants,
			candidate.x,
			y,
			candidate.z,
		);
		const nonOverlapping: BlockSetPlacement[] = [];
		for (let j = 0; j < placements.length; j++) {
			const placement = placements[j];
			if (!placement || reservedPositions[placementKey(placement)])
				continue;
			nonOverlapping.push(placement);
		}
		const previousCount = action.get(entity).length;
		action.addFromRotatableBlockObjectAt(entity, nonOverlapping, true);
		const queued = action.get(entity);
		// ワールドの空気判定を通り、実際に追加された座標だけを後続NGTOから保護する。
		for (let j = previousCount; j < queued.length; j++)
			reservedPositions[placementKey(queued[j])] = true;
	}
	if (appendAction(entity, action) === 0)
		return "範囲内に配置可能な地点がありません（地面が草・土でないか、設置先が空いていません）";
	return null;
}

function erasePlants(
	entity: EntityVehicle,
	request: BrushPlantsRequest,
): string | null {
	const preset = getPlantsPresetById(request.presetId);
	if (!preset) return "サーバー側に選択中の草木プリセットがありません";
	if (preset.ngtoList.length === 0)
		return "サーバー側で読み込み可能な草木データがありません";
	const world = RTMApiCompat.getWorld(entity);
	const targetKeys = getPresetBlockKeys(preset);
	const action = new BlockBuilder();
	const air = new BlockSet(RTMApiCompat.getBlockAir(), 0);
	const radiusSq = request.radius * request.radius;
	for (
		let x = request.centerX - request.radius;
		x <= request.centerX + request.radius;
		x++
	) {
		for (
			let z = request.centerZ - request.radius;
			z <= request.centerZ + request.radius;
			z++
		) {
			const dx = x - request.centerX;
			const dz = z - request.centerZ;
			if (dx * dx + dz * dz > radiusSq) continue;
			const groundY = getEraseGroundY(world, x, z, targetKeys);
			for (let y = groundY + 1; y <= 255; y++) {
				const block = RTMApiCompat.getBlock(world, x, y, z);
				const metadata = RTMApiCompat.getMetadata(world, x, y, z);
				if (!block || metadata === null) continue;
				const key = blockSetKey(new BlockSet(block, metadata));
				if (targetKeys[key]) action.add(entity, air, x, y, z);
			}
		}
	}
	if (appendAction(entity, action) === 0)
		return "範囲内に選択中のプリセットと一致する草木がありません";
	return null;
}

function processRequest(entity: EntityVehicle, hostPlayer: EntityPlayer): void {
	const dataMap = entity.getResourceState().getDataMap();
	const request = NGTOBuilderUtil.getJsonData<BrushPlantsRequest>(
		dataMap,
		"brushRequest",
	);
	if (!request || request.id === dataMap.getInt("lastBrushRequestId")) return;
	dataMap.setInt("lastBrushRequestId", request.id, 0);
	let failure: string | null = null;
	request.radius = Math.max(1, Math.min(64, Math.floor(request.radius)));
	request.density = Math.max(0, Math.min(100, Math.floor(request.density)));
	request.centerX = Math.floor(request.centerX);
	request.centerZ = Math.floor(request.centerZ);
	try {
		if (request.presetSignature !== getPlantsPresetSignature()) {
			failure = `クライアントとサーバーの草木プリセットが一致しません (Client: ${request.presetSignature || "未取得"}, Server: ${getPlantsPresetSignature()})`;
		} else if (request.action === "generate") {
			failure = generatePlants(entity, request);
		} else if (request.action === "erase") {
			failure = erasePlants(entity, request);
		} else {
			failure = "不明な操作が要求されました";
		}
	} catch (error) {
		ErrorLogger.log("plantsBrush", "processRequest", error, {
			side: "SERVER",
			entity: entity,
			entityId: ErrorLogger.capture(() => entity.getEntityId()),
			player: hostPlayer,
			playerId: ErrorLogger.capture(() => hostPlayer.getEntityId()),
			requestId: request.id,
			action: request.action,
			center: `[${request.centerX}, ${request.centerZ}]`,
			radius: request.radius,
			density: request.density,
			presetId: request.presetId,
			clientPresetSignature: request.presetSignature,
			serverPresetSignature: ErrorLogger.capture(() =>
				getPlantsPresetSignature(),
			),
		});
		failure =
			"サーバー側の処理中にエラーが発生しました。詳細はサーバーログを確認してください";
	}
	if (failure)
		RTMApiCompat.sendChatMessage(
			hostPlayer,
			`§e[NGTO Builder2] 草木ブラシを実行できません: ${failure}`,
		);
	dataMap.setInt("lastProcessedBrushRequestId", request.id, 1);
	dataMap.setBoolean("canUndo", UndoManager.canUndo(entity), 1);
}

function onUpdate2(
	entity: EntityVehicle,
	scriptExecuter: ScriptExecuter,
): void {
	const dataMap = entity.getResourceState().getDataMap();
	builder = builderHashMap.get(entity);
	if (!builder) return;
	if (dataMap.getBoolean("isEndEdit")) {
		entity.setDead();
		return;
	}
	processRequest(entity, hostPlayerList.get(entity));
	if (!builder.isFinished(entity)) {
		dataMap.setBoolean("isBuilding", true, 1);
		builder.doBuild(entity, BUILD_LIMIT);
	}
	if (builder.isFinished(entity)) dataMap.setBoolean("isBuilding", false, 1);

	if (dataMap.getBoolean("isUndo") && builder.isFinished(entity)) {
		const undo = UndoManager.getLastData(entity);
		if (undo) {
			undo.doBuild(entity, BUILD_LIMIT);
			if (undo.isFinished(entity)) {
				UndoManager.pop(entity);
				dataMap.setBoolean("isUndo", false, 1);
			}
		} else {
			dataMap.setBoolean("isUndo", false, 1);
		}
		dataMap.setBoolean("canUndo", UndoManager.canUndo(entity), 1);
	}
}

var hostPlayerList: WeakHashMap<Entity, EntityPlayer>;
var builderHashMap: WeakHashMap<Entity, BlockBuilder>;
var Version: string;
hostPlayerList = new WeakHashMap();
builderHashMap = new WeakHashMap();

function onUpdate(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	entity.rotationYaw = 0;
	const dataMap = entity.getResourceState().getDataMap();
	let hostPlayer = hostPlayerList.get(entity);
	const restoredHost = NGTOToolSwitchServer.restoreHost(entity);
	if (restoredHost) {
		hostPlayer = restoredHost;
		hostPlayerList.put(entity, restoredHost);
		dataMap.setBoolean("isInitializedServer", false, 1);
		init(entity, scriptExecuter);
		dataMap.setBoolean("canUndo", UndoManager.canUndo(entity), 1);
	}
	const rider = RTMApiCompat.getRider(entity) as unknown as EntityPlayer;
	const ridingEntity = RTMApiCompat.getRidingEntity(entity);
	if (dataMap.getString("VERSIONS") === "")
		dataMap.setString("VERSIONS", Version, 1);
	RTMApiCompat.doFollowing(entity, hostPlayer);
	if (!hostPlayer) {
		init(entity, scriptExecuter);
		let player: EntityPlayer | null = null;
		if (rider) player = rider;
		else if (ridingEntity instanceof EntityPlayer) player = ridingEntity;
		if (player) {
			hostPlayerList.put(entity, player);
			dataMap.setString(
				"hostPlayerEntityId",
				String(player.getEntityId()),
				1,
			);
			if (rider) {
				RTMApiCompat.dismountPlayer(entity);
				RTMApiCompat.startRiding(entity, rider);
			}
		}
	} else if (rider) {
		RTMApiCompat.dismountPlayer(entity);
		dataMap.setBoolean("isEndEdit", true, 1);
	} else {
		if (dataMap.getBoolean("isInitializedServer"))
			dataMap.setBoolean("isInitializedServer", false, 1);
		if (NGTOToolSwitchServer.update(entity, hostPlayer)) return;
		onUpdate2(entity, scriptExecuter);
	}
}
