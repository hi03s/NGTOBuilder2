import { NGTOToolSwitchServer } from "../NGTOToolSwitchServer";
import { BlockSet } from "jp.ngt.ngtlib.block";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ScriptExecuter } from "jp.ngt.rtm.modelpack";
import { WeakHashMap } from "java.util";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { BlockBuilder } from "../../lib_hi03toolkit_1_0/lib_BlockBuilder";
import { NGTOBuilderUtil } from "../../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompat";
import { UndoManager } from "../../lib_hi03toolkit_1_0/lib_UndoManager";
import {
	generateMountainBlocks,
	MountainBlock,
	RidgeNode,
} from "./mountain_generator";

Version = "2.3.2";
blockLimit = 1000;
ridgeWidthLimit = 128;
ridgeHeightLimit = 128;
totalBlockLimit = 500000;

let builder: BlockBuilder;
var blockLimit: number;
var ridgeWidthLimit: number;
var ridgeHeightLimit: number;
var totalBlockLimit: number;

export type ReceiveData_yama = {
	nodes: RidgeNode[];
	baseY: number;
	roundnessMode: number;
	sagMode: number;
};

function init(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	const dataMap = entity.getResourceState().getDataMap();
	if (dataMap.getBoolean("isInitializedServer")) return;
	dataMap.setBoolean("isInitializedServer", true, 1);
	builder = builderHashMap.get(entity);
	if (!builder) {
		builder = new BlockBuilder();
		builderHashMap.put(entity, builder);
	} else builder.clear(entity);
	dataMap.setBoolean("buildComplete", false, 1);
	dataMap.setBoolean("isInitializedBuild", false, 1);
}

function getBlockSet(block: MountainBlock): BlockSet {
	if (block[3] === "grass")
		return new BlockSet(RTMApiCompat.getBlockGrass(), 0);
	if (block[3] === "dirt")
		return new BlockSet(RTMApiCompat.getBlockDirt(), 0);
	return new BlockSet(RTMApiCompat.getBlockStone(), 0);
}

function onUpdate2(
	entity: EntityVehicle,
	scriptExecuter: ScriptExecuter,
): void {
	const dataMap = entity.getResourceState().getDataMap();
	const hostPlayer = hostPlayerList.get(entity);
	if (dataMap.getBoolean("isEndEdit")) entity.setDead();

	const receiveData = NGTOBuilderUtil.getJsonData<ReceiveData_yama>(
		dataMap,
		"sendData",
	);
	const cancelBuild = dataMap.getBoolean("cancelBuild");
	if (receiveData) {
		const isInitializedBuild = dataMap.getBoolean("isInitializedBuild");
		if (!isInitializedBuild) {
			let maxWidth = 0;
			let maxHeight = 0;
			for (let i = 0; i < receiveData.nodes.length; i++) {
				maxWidth = Math.max(maxWidth, receiveData.nodes[i].width);
				maxHeight = Math.max(maxHeight, receiveData.nodes[i].height);
			}
			if (receiveData.nodes.length < 2) {
				RTMApiCompat.sendChatMessage(
					hostPlayer,
					`[NGTO Builder2] 稜線の通過点が不足しています`,
				);
			} else if (maxWidth > ridgeWidthLimit) {
				RTMApiCompat.sendChatMessage(
					hostPlayer,
					`[NGTO Builder2] 山幅が上限を超えています (${maxWidth} / ${ridgeWidthLimit}[m])`,
				);
			} else if (maxHeight > ridgeHeightLimit) {
				RTMApiCompat.sendChatMessage(
					hostPlayer,
					`[NGTO Builder2] 尾根の高さが上限を超えています (${maxHeight} / ${ridgeHeightLimit}[m])`,
				);
			} else {
				const blocks = generateMountainBlocks(
					receiveData.nodes,
					receiveData.baseY,
					receiveData.roundnessMode,
					receiveData.sagMode,
					totalBlockLimit,
				);
				if (blocks.length > totalBlockLimit) {
					RTMApiCompat.sendChatMessage(
						hostPlayer,
						`[NGTO Builder2] ブロック数が上限を超えています (${blocks.length} / ${totalBlockLimit}[blocks])`,
					);
				} else {
					for (let i = 0; i < blocks.length; i++) {
						const block = blocks[i];
						builder.add(
							entity,
							getBlockSet(block),
							block[0],
							block[1],
							block[2],
						);
					}
					UndoManager.backupFromBlockBuilder(entity, builder);
					dataMap.setBoolean(
						"canUndo",
						UndoManager.canUndo(entity),
						1,
					);
				}
			}
			dataMap.setBoolean("isInitializedBuild", true, 1);
		}
		if (cancelBuild) {
			const remainingCount = builder.getCount(entity);
			UndoManager.removeUnbuiltBlocks(entity, remainingCount);
			builder.clear(entity);
		}
		builder.doBuild(entity, blockLimit);
		if (builder.isFinished(entity)) {
			RTMApiCompat.sendChatMessage(
				hostPlayer,
				"[NGTO Builder2] 生成終了",
			);
			builder.clear(entity);
			dataMap.setBoolean("isInitializedBuild", false, 1);
			dataMap.setBoolean("isBuilding", false, 1);
			dataMap.setBoolean("cancelBuild", false, 1);
			NGTOBuilderUtil.resetJsonData(dataMap, "sendData");
		}
	}

	if (dataMap.getBoolean("isUndo")) {
		const lastUndoBuild = UndoManager.getLastData(entity);
		if (lastUndoBuild) {
			lastUndoBuild.doBuild(entity, blockLimit);
			if (lastUndoBuild.isFinished(entity)) {
				UndoManager.pop(entity);
				dataMap.setBoolean("isUndo", false, 1);
				dataMap.setBoolean("canUndo", UndoManager.canUndo(entity), 1);
			}
		} else dataMap.setBoolean("isUndo", false, 1);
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
		if (rider) {
			hostPlayerList.put(entity, rider);
			dataMap.setString(
				"hostPlayerEntityId",
				String(rider.getEntityId()),
				1,
			);
			RTMApiCompat.dismountPlayer(entity);
			RTMApiCompat.startRiding(entity, rider);
		} else if (ridingEntity instanceof EntityPlayer) {
			hostPlayerList.put(entity, ridingEntity);
			dataMap.setString(
				"hostPlayerEntityId",
				String(ridingEntity.getEntityId()),
				1,
			);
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
