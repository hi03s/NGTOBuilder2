// pnpm build
// node -e "require('fs').mkdirSync('artifacts/tool-wheel-tests',{recursive:true})"
// javac -d artifacts/tool-wheel-tests tests/NGTOToolWheelScreenFixture.java
// jjs -cp artifacts/tool-wheel-tests -scripting tests/tool_wheel_nashorn.js
var RTMCore = { VERSION: "2.4.24" };
var GuiScreen = Java.type("NGTOToolWheelScreenFixture");
var values = { hostPlayerEntityId: "7" },
	held = { 15: true },
	buttons = {};
var data = {
	getString: function (key) {
		return values[key] || "";
	},
	setString: function (key, value) {
		values[key] = value;
	},
	getBoolean: function (key) {
		return !!values[key];
	},
	setBoolean: function (key, value) {
		values[key] = value;
	},
	getInt: function (key) {
		return values[key] || 0;
	},
};
var entity = {
	field_70128_L: false,
	getResourceState: function () {
		return {
			getDataMap: function () {
				return data;
			},
		};
	},
};
var player = {
	func_145782_y: function () {
		return 7;
	},
};
var mc = {
	field_71462_r: null,
	field_71443_c: 800,
	field_71440_d: 600,
	func_147108_a: function (screen) {
		if (this.field_71462_r) this.field_71462_r.func_146281_b();
		this.field_71462_r = screen;
	},
	func_71381_h: function () {},
};
var NGTUtilClient = {
	getMinecraft: function () {
		return mc;
	},
};
var MCWrapperClient = {
	getPlayer: function () {
		return player;
	},
};
var NGTLog = { debug: function () {}, sendChatMessage: function () {} };
var Keyboard = {
	KEY_TAB: 15,
	KEY_LEFT: 203,
	KEY_RIGHT: 205,
	KEY_ESCAPE: 1,
	KEY_RETURN: 28,
	KEY_Z: 44,
	KEY_Q: 16,
	isKeyDown: function (key) {
		return !!held[key];
	},
};
var Mouse = {
	isButtonDown: function (button) {
		return !!buttons[button];
	},
	setCursorPosition: function () {},
};
var NGTOToolGui = {
	renderWheel: function (selected, choose) {
		choose(400, 300);
		return true;
	},
};
var NGTOBuilderUtil = {
	getJsonData: function (d, key) {
		try {
			return JSON.parse(String(d.getString(key)).split("☆").join(","));
		} catch (error) {
			return null;
		}
	},
	sendJsonData: function (d, key, value) {
		d.setString(key, JSON.stringify(value));
	},
};
var folder = "dist/assets/minecraft/scripts/ngtobuilder2/";
var catalog = readFully(folder + "NGTOTools.js");
// Simulate AE's include expansion, which removes backslashes.
eval(catalog.replace(/\\(.)/g, "$1"));
if (NGTO_TOOLS[0].name !== String.fromCharCode(0x5730, 0x9762, 0x8a2d, 0x7f6e))
	throw new Error("Japanese labels lost during AE include expansion");
var wheelSource = readFully(folder + "NGTOToolWheel.js");
var alias = /(\w+)\.RTMApiCompat\.getToolModel/.exec(wheelSource)[1];
this[alias] = {
	RTMApiCompat: {
usesMountedToolHost: function () { return false; },
		getToolModel: function () {
			return "NGTOBuilder2_Flat";
		},
	},
};
eval(wheelSource.slice(wheelSource.indexOf("var wheelActive =")));
if (!NGTOToolWheel.update(entity, true)) throw new Error("Wheel did not open");
var screen = mc.field_71462_r;
if (screen.func_73868_f()) throw new Error("Wheel pauses the world");
screen.func_73863_a(200, 150, 0);
screen.press(205);
screen.func_73863_a(200, 150, 0);
if (values.ngtoToolSwitchRequest) throw new Error("Premature switch request");
held[15] = false;
screen.func_73876_c();
if (JSON.parse(values.ngtoToolSwitchRequest).target !== "NGTOBuilder2_Liner")
	throw new Error("SRG arrow/release selection failed");
if (mc.field_71462_r !== null) throw new Error("Screen did not close");
values.ngtoToolSwitchRequest = "";
NGTOToolWheel.update(entity, true);
held[15] = true;
NGTOToolWheel.update(entity, true);
screen = mc.field_71462_r;
buttons[0] = true;
screen.click(280, 150, 0);
if (JSON.parse(values.ngtoToolSwitchRequest).target !== "NGTOBuilder2_Prop")
	throw new Error("SRG mouse callback failed");
if (!NGTOToolWheel.update(entity, true))
	throw new Error("Held confirm click leaked");
print(
	"Java 8 Nashorn: SRG callbacks, arrows, TAB release, click confirmation, input gate and AE labels passed"
);
