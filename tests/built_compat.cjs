// Run after pnpm build. Evaluate the emitted compatibility dispatchers and
// their includes, since transpileModule tests do not exercise that layer.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../dist/assets/minecraft");
function scripts(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const file = path.join(dir, entry.name);
		return entry.isDirectory()
			? scripts(file)
			: file.endsWith(".js")
				? [file]
				: [];
	});
}

const oldPath = "lib_hi03toolkit_1_0";
const methods = new Map();
for (const file of scripts(root)) {
	const source = fs.readFileSync(file, "utf8");
	assert.ok(!file.includes(oldPath) && !source.includes(oldPath), file);
	for (const [, alias, type, name] of source.matchAll(
		/\b(RTMX_COMPAT_\w+)\.(RTMApiCompat(?:Client)?)\.(\w+)\s*\(/g,
	)) {
		methods.set(alias + "." + type + "." + name, { alias, type, name });
	}
}
assert.ok(methods.size > 0);

function expand(resource) {
	return fs
		.readFileSync(path.join(root, resource), "utf8")
		.replace(/^\s*\/\/include <([^>]+)>\s*$/gm, (_, included) =>
			expand(included),
		);
}

const library = "scripts/lib_ngtobuilder2";
for (const [version, apple] of [
	["1.7.10.46", false],
	["1.7.10.41 KaizPatchX/1.10.4", false],
	["2.4.24", false],
	["2.4.24", true],
]) {
	const labels = [];
	const context = vm.createContext({
		Packages: {
			java: { util: { HashMap: Map } },
			jp: {
				ngt: {
					rtm: { RTMCore: { VERSION: version } },
					ngtlib: {
						util: {
							NGTUtilClient: {
								getMinecraft: () => ({
									field_71466_p: {
										func_78261_a: (...args) =>
											labels.push(args),
									},
								}),
							},
						},
					},
				},
			},
			net: {
				minecraftforge: {
					fml: { common: { Loader: { isModLoaded: () => apple } } },
				},
			},
		},
	});
	for (const type of ["RTMApiCompat", "RTMApiCompatClient"])
		vm.runInContext(
			expand(library + "/lib_" + type + ".compat.js"),
			context,
		);
	for (const { alias, type, name } of methods.values())
		assert.equal(
			typeof context[alias]?.[type]?.[name],
			"function",
			version + " " + type + "." + name,
		);
	if (version.includes("KaizPatch")) {
		const { alias, type } = [...methods.values()].find(
			({ name }) => name === "drawGuiTextWithShadow",
		);
		context[alias][type].drawGuiTextWithShadow("Ground", 10, 20, 0xffffff);
		assert.deepEqual(labels, [["Ground", 10, 20, 0xffffff]]);
	}
}
console.log(
	`Checked ${methods.size} emitted compatibility calls across all four targets.`,
);
