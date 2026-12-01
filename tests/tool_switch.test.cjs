const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require(
	require.resolve("typescript", {
		paths: [path.dirname(require.resolve("rtm-ts/package.json"))],
	}),
);
const root = path.resolve(__dirname, "../src/common/assets/minecraft/scripts");
const compatPath =
	"@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompat";
const util = {
	getJsonData(data, key) {
		try {
			return JSON.parse(data.getString(key).split("☆").join(","));
		} catch {
			return null;
		}
	},
	sendJsonData(data, key, value) {
		data.setString(key, JSON.stringify(value).split(",").join("☆"));
	},
};
function load(file, modules = {}, resolver) {
	const context = vm.createContext({
		exports: {},
		require: (name) => modules[name] || (resolver && resolver(name)) || {},
	});
	const source = fs.readFileSync(path.join(root, file), "utf8");
	const output = ts.transpileModule(source, {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES5,
		},
	}).outputText;
	vm.runInContext(output, context);
	return { context, exports: context.exports };
}
function setup(mounted = true, version = mounted ? "1.7.10.46" : "2.4.24") {
	const values = { hostPlayerEntityId: "7" },
		held = new Set(),
		buttons = new Set(),
		messages = [];
	const data = {
		getString: (key) => String(values[key] ?? ""),
		setString: (key, value) => (values[key] = value),
		getBoolean: (key) => !!values[key],
		setBoolean: (key, value) => (values[key] = value),
		getInt: (key) => Number(values[key] ?? 0),
		setInt: (key, value) => (values[key] = value),
	};
	class Player {
		getEntityId() {
			return 7;
		}
	}
	const player = new Player();
	const entity = {
		getResourceState: () => ({ getDataMap: () => data }),
		isDead: false,
		getModelName: () => model,
	};
	let rider = mounted ? player : null,
		model = "NGTOBuilder2_Flat",
		focused = 0,
		selected = -1;
	const mc = {
		currentScreen: null,
		displayWidth: 800,
		displayHeight: 600,
		displayGuiScreen(screen) {
			if (this.currentScreen) this.currentScreen.onGuiClosed?.();
			this.currentScreen = screen;
		},
		setIngameFocus() {
			focused++;
		},
	};
	const compat = {
		getWorld: () => ({ getEntityByID: (id) => (id === 7 ? player : null) }),
		getToolModel: () => model,
		usesMountedToolHost: () => mounted,
		getRidingEntity: () => rider,
		getRider: () => null,
		doFollowing() {},
		switchToolModel(e, target) {
			model = target;
			return true;
		},
		sendChatMessage(p, text) {
			messages.push(text);
		},
	};
	const modules = {
		"jp.ngt.rtm": {
			RTMCore: { VERSION: version },
		},
		[compatPath]: { RTMApiCompat: compat },
		"../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil": { NGTOBuilderUtil: util },
		"net.minecraft.entity.player": { EntityPlayer: Player },
		"jp.ngt.ngtlib.io": {
			NGTLog: {
				debug() {},
				sendChatMessage(p, text) {
					messages.push(text);
				},
			},
		},
		"jp.ngt.ngtlib.util": {
			NGTUtilClient: { getMinecraft: () => mc },
			MCWrapperClient: { getPlayer: () => player },
		},
		"net.minecraft.client.gui": { GuiScreen: class {} },
		"org.lwjgl.input": {
			Keyboard: {
				KEY_TAB: "TAB",
				KEY_LEFT: "LEFT",
				KEY_RIGHT: "RIGHT",
				KEY_RETURN: "RETURN",
				KEY_Z: "Z",
				KEY_Q: "Q",
				KEY_ESCAPE: "ESC",
				isKeyDown: (key) => held.has(key),
			},
			Mouse: {
				getX: () => 400,
				getY: () => 300,
				isButtonDown: (button) => buttons.has(button),
				setCursorPosition() {},
			},
		},
		"./NGTOToolGui": {
			NGTOToolGui: {
				renderWheel(value, choose) {
					selected = choose(400, 300);
					return true;
				},
			},
		},
	};
	const catalog = load("ngtobuilder2/NGTOTools.ts", modules).exports;
	modules["./NGTOTools"] = catalog;
	const wheel = load("ngtobuilder2/NGTOToolWheel.ts", modules);
	wheel.context.Java = {
		extend(type, overrides) {
			return function () {
				this.width = 400;
				this.height = 300;
				Object.assign(this, overrides);
			};
		},
	};
	const server = load("ngtobuilder2/NGTOToolSwitchServer.ts", modules).exports
		.NGTOToolSwitchServer;
	return {
		values,
		held,
		buttons,
		messages,
		data,
		player,
		entity,
		compat,
		modules,
		catalog,
		wheel: wheel.exports.NGTOToolWheel,
		server,
		mc,
		request(target = "NGTOBuilder2_Liner") {
			util.sendJsonData(data, "ngtoToolSwitchRequest", { target });
		},
		target: () => util.getJsonData(data, "ngtoToolSwitchRequest")?.target,
		open() {
			held.add("TAB");
			this.wheel.update(entity, true);
			return mc.currentScreen;
		},
		setRider(value) {
			rider = value;
		},
		model: () => model,
		selected: () => selected,
		focused: () => focused,
	};
}

test("all eleven tools have real models, icons and both client/server integration", () => {
	const s = setup();
	assert.equal(s.catalog.NGTO_TOOLS.length, 11);
	for (const tool of s.catalog.NGTO_TOOLS) {
		const json = JSON.parse(
			fs.readFileSync(
				path.resolve(
					__dirname,
					"../src/common/json/ModelVehicle_" + tool.model + ".json",
				),
				"utf8",
			),
		);
		assert.ok(
			fs.existsSync(
				path.resolve(root, "../textures/ngtobuilder2", tool.icon),
			),
		);
		assert.ok(tool.name.length > 0);
		const render = fs.readFileSync(
			path.join(
				root,
				"..",
				json.model.rendererPath.replace(/\.js$/, ".ts"),
			),
			"utf8",
		);
		assert.match(render, /NGTOToolWheel.update/);
	}
	for (let i = 0; i < 11; i++) {
		const angle = (i * 2 * Math.PI) / 11;
		assert.equal(
			s.catalog.wheelIndex(
				Math.sin(angle) * 100,
				-Math.cos(angle) * 100,
				3,
			),
			i,
		);
	}
	assert.equal(s.catalog.wheelIndex(0, 0, 4), 4);
	assert.equal(s.catalog.toolIndex("other_model"), -1);
});

test("1.7.10 opens the wheel in the world without creating a GuiScreen adapter", () => {
	const s = setup(true, "1.7.10.41 KaizPatchX/1.10.4");
	assert.ok(s.open(), "blank screen captures mouse input");
	assert.equal(s.selected(), 0);
	s.held.add("RIGHT");
	assert.equal(s.wheel.update(s.entity, true), true);
	assert.equal(s.selected(), 1);
	s.wheel.update(s.entity, true);
	assert.equal(s.selected(), 1);
	s.held.clear();
	assert.equal(s.wheel.update(s.entity, true), true);
	assert.equal(s.mc.currentScreen, null);
	assert.equal(s.target(), "NGTOBuilder2_Liner");
	assert.equal(s.server.update(s.entity, s.player), true);
});

test("TAB release confirms arrow selection without pausing or changing client models", () => {
	const s = setup(false),
		screen = s.open();
	assert.equal(screen.doesGuiPauseGame(), false);
	assert.equal(screen.func_73868_f(), false);
	assert.equal(s.target(), undefined);
	screen.drawScreen(200, 150);
	screen.keyTyped("", "LEFT");
	screen.drawScreen(200, 150);
	assert.equal(s.selected(), 10);
	screen.func_73869_a("", "RIGHT");
	screen.func_73869_a("", "RIGHT");
	screen.func_73863_a(200, 150);
	assert.equal(s.selected(), 1, "stationary mouse preserves arrow selection");
	s.held.clear();
	screen.func_73876_c();
	assert.equal(s.target(), "NGTOBuilder2_Liner");
	assert.equal(s.model(), "NGTOBuilder2_Flat");
	assert.equal(s.mc.currentScreen, null);
	assert.equal(s.focused(), 1);
	assert.equal(s.server.update(s.entity, s.player), true);
	assert.equal(s.model(), "NGTOBuilder2_Liner");
	assert.equal(s.server.restoreHost(s.entity), s.player);
	assert.equal(s.server.restoreHost(s.entity), null);
});

test("left click confirms once and input is gated in a fresh renderer until release", () => {
	const s = setup(false),
		screen = s.open();
	screen.mouseClicked(280, 150, 1);
	assert.equal(s.mc.currentScreen, screen);
	s.buttons.add(0);
	screen.mouseClicked(280, 150, 0);
	assert.equal(s.target(), "NGTOBuilder2_Prop");
	screen.updateScreen();
	screen.mouseClicked(200, 50, 0);
	assert.equal(s.focused(), 1);
	assert.equal(s.server.update(s.entity, s.player), true);
	const fresh = load("ngtobuilder2/NGTOToolWheel.ts", s.modules).exports
		.NGTOToolWheel;
	assert.equal(fresh.update(s.entity, true), true);
	s.held.clear();
	assert.equal(
		fresh.update(s.entity, true),
		true,
		"held click remains blocked",
	);
	s.buttons.clear();
	assert.equal(fresh.update(s.entity, true), false);
	assert.equal(s.values.ngtoWheelInputBlocked, false);
});

test("Escape, dead entity and unchanged selection never send a switch", () => {
	for (const reason of ["escape", "dead", "unchanged"]) {
		const s = setup(false),
			screen = s.open();
		if (reason === "escape") screen.keyTyped("", "ESC");
		else {
			s.entity.isDead = reason === "dead";
			s.held.clear();
			screen.updateScreen();
		}
		assert.equal(s.target(), undefined);
		assert.equal(s.mc.currentScreen, null);
	}
});

test("only primary local-host rendering opens the wheel, and existing GUIs are respected", () => {
	const s = setup();
	s.held.add("TAB");
	assert.equal(s.wheel.update(s.entity, false), false);
	s.values.hostPlayerEntityId = "8";
	assert.equal(s.wheel.update(s.entity, true), false);
	s.values.hostPlayerEntityId = "7";
	s.mc.currentScreen = {};
	assert.equal(s.wheel.update(s.entity, true), false);
});

test("building, Undo and pending requests block both client and server handoffs", () => {
	for (const [key, value] of [
		["isBuilding", true],
		["isUndo", true],
		["sendData", "{}"],
		["brushRequest", '{"id":5}'],
		["snowfallRequest", '{"id":5}'],
	]) {
		const s = setup();
		s.values[key] = value;
		assert.equal(s.open(), null, key);
		s.request();
		assert.equal(s.server.update(s.entity, s.player), false);
		assert.equal(s.values.ngtoToolSwitchResult, "busy");
		assert.equal(s.model(), "NGTOBuilder2_Flat");
	}
});

test("completed brush requests allow switching and are cleared to prevent replay", () => {
	const s = setup();
	s.values.brushRequest = '{"id":5}';
	s.values.lastProcessedBrushRequestId = 5;
	s.values.snowfallRequest = '{"id":6}';
	s.values.lastSnowfallRequestId = 6;
	assert.equal(s.catalog.isToolBusy(s.data), false);
	s.request();
	assert.equal(s.server.update(s.entity, s.player), true);
	assert.equal(s.values.brushRequest, "");
	assert.equal(s.values.snowfallRequest, "");
	assert.equal(s.values.isInitializedServer, false);
});

test("snowfall completion is synchronized so the client can switch after using the brush", () => {
	const s = setup();
	const synced = {};
	s.data.setInt = (key, value, flag) => {
		s.values[key] = value;
		if (flag === 1) synced[key] = value;
	};
	s.values.snowfallRequest = JSON.stringify({
		id: 23,
		action: "accumulate",
		radius: 1,
		density: 10,
		maxThickness: 1,
		increment: 1,
		centerX: 0,
		centerZ: 0,
	});
	class JavaMap extends Map {
		put(key, value) {
			this.set(key, value);
		}
	}
	const loaded = load(
		"ngtobuilder2/brush/server_snowfall.ts",
		s.modules,
		(name) => {
			if (name === "java.util") return { WeakHashMap: JavaMap };
			if (name.endsWith("/lib_NGTOBuilderUtil"))
				return { NGTOBuilderUtil: util };
			if (name.endsWith("/lib_UndoManager"))
				return { UndoManager: { canUndo: () => true } };
		},
	);
	loaded.context.accumulateSnow = () => {};
	loaded.context.processRequest(s.entity);
	assert.equal(synced.lastSnowfallRequestId, 23);
	const clientData = { ...s.data, getInt: (key) => synced[key] ?? 0 };
	assert.equal(s.catalog.isToolBusy(clientData), false);
});

test("server rejects invalid tools, owners, mounts and missing models", () => {
	for (const failure of [
		"invalid_tool",
		"invalid_owner",
		"invalid_mount",
		"missing_model",
		"internal_error",
	]) {
		const s = setup();
		s.request(failure === "invalid_tool" ? "OtherPack_Model" : undefined);
		if (failure === "invalid_owner") s.values.hostPlayerEntityId = "9";
		if (failure === "invalid_mount") s.setRider(null);
		if (failure === "missing_model") s.compat.switchToolModel = () => false;
		if (failure === "internal_error")
			s.compat.switchToolModel = () => {
				throw Error("missing");
			};
		assert.equal(s.server.update(s.entity, s.player), false);
		assert.equal(s.values.ngtoToolSwitchResult, failure);
		assert.equal(s.data.getString("ngtoToolSwitchHost"), "");
		assert.equal(s.data.getString("ngtoToolSwitchRequest"), "");
	}
});

test("1.12.2 host handoff works without a mount and rejects stale/dead hosts", () => {
	const s = setup(false);
	s.request();
	assert.equal(s.server.update(s.entity, s.player), true);
	assert.equal(s.server.restoreHost(s.entity), s.player);
	for (const id of ["7", "07", "NaN", "-1", "9"]) {
		s.values.ngtoToolSwitchHost = id;
		s.player.isDead = id === "7";
		assert.equal(s.server.restoreHost(s.entity), null);
	}
});

// Exercise the real onUpdate/init path in each registered tool after a model swap.
for (const model of fs
	.readdirSync(path.resolve(__dirname, "../src/common/json"))
	.filter((name) => name.startsWith("ModelVehicle_NGTOBuilder2_"))) {
	const json = JSON.parse(
		fs.readFileSync(
			path.resolve(__dirname, "../src/common/json", model),
			"utf8",
		),
	);
	test(
		json.name +
			" restores host, initializes once and resumes normal updates",
		() => {
			const s = setup(false);
			class JavaMap extends Map {
				put(key, value) {
					this.set(key, value);
				}
			}
			let initialized = 0,
				updated = 0;
			const resolver = (name) => {
				if (name.endsWith("/lib_NGTOBuilderUtil"))
					return { NGTOBuilderUtil: util };
				if (name.endsWith("/NGTOToolSwitchServer"))
					return { NGTOToolSwitchServer: s.server };
				if (name.endsWith("/lib_BlockBuilder"))
					return {
						BlockBuilder: class {
							clear() {}
						},
					};
				if (name.endsWith("/lib_UndoManager"))
					return { UndoManager: { canUndo: () => true } };
				if (name.endsWith("/lib_RotatableBlockObjectMapper"))
					return { BlockDiffusionMode: { CLASSIC: 3 } };
				if (name === "java.util")
					return { WeakHashMap: JavaMap, HashMap: JavaMap };
				if (name === "./plants_common")
					return { getPlantsPresetSignature: () => "preset" };
			};
			const loaded = load(
				json.serverScriptPath
					.replace(/^scripts\//, "")
					.replace(/\.js$/, ".ts"),
				s.modules,
				resolver,
			);
			const init = loaded.context.init;
			loaded.context.init = (...args) => {
				initialized++;
				return init(...args);
			};
			loaded.context.onUpdate2 = () => updated++;
			s.values.ngtoToolSwitchHost = "7";
			s.values.isInitializedServer = true;
			loaded.context.onUpdate(s.entity, {});
			assert.equal(initialized, 1);
			assert.equal(updated, 1);
			assert.equal(s.values.canUndo, true);
			loaded.context.onUpdate(s.entity, {});
			assert.equal(initialized, 1);
			assert.equal(updated, 2);
		},
	);
}
