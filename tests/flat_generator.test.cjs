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
const scripts = path.resolve(
	__dirname,
	"../src/common/assets/minecraft/scripts",
);
function load(file, modules = {}) {
	const exports = {};
	vm.runInNewContext(
		ts.transpileModule(fs.readFileSync(path.join(scripts, file), "utf8"), {
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES5,
			},
		}).outputText,
		{ exports, require: (name) => modules[name] },
	);
	return exports;
}
const { BezierCurve3D } = load("lib_hi03toolkit_1_0/lib_BezierCurve3D.ts");
const { createFlatSurface, fillFlatColumns, flatPreviewTriangles } = load(
	"ngtobuilder2/liner/flat_generator.ts",
);
function line(a, b) {
	const lerp = (t) => a.map((value, i) => value + (b[i] - value) * t);
	return new BezierCurve3D(a, lerp(1 / 3), lerp(2 / 3), b);
}
function columns(surface, limit = Infinity) {
	return fillFlatColumns(surface, limit);
}
function rectangle(width, length, top, baseY) {
	const a = [0, top, 0],
		b = [width, top, 0];
	const c = [width, top, length],
		d = [0, top, length];
	return {
		baseY,
		tops: [
			[a, b, c],
			[a, c, d],
		],
		yaws: [0, 0],
	};
}

test("straight ground covers every column, including caps, with one common bottom", () => {
	const surface = createFlatSurface(
		[line([0.5, 64.5, 0.5], [0.5, 64.5, 20.5])],
		2,
		0,
		-4,
	);
	const filled = columns(surface);
	assert.equal(surface.baseY, 60);
	assert.equal(filled.columns.length, 5 * 21);
	assert.equal(filled.blockCount, 5 * 21 * 5);
	const map = new Map(filled.columns.map((p) => [p.x + "," + p.z, p.topY]));
	for (let x = -2; x <= 2; x++)
		for (let z = 0; z <= 20; z++) assert.equal(map.get(x + "," + z), 64);
});

test("ascending, descending and negative-height paths fill down to the same bottom", () => {
	for (const reverse of [false, true]) {
		const ends = [
			[-4.5, -12.5, -20.5],
			[-4.5, -2.5, -0.5],
		];
		if (reverse) ends.reverse();
		const surface = createFlatSurface([line(...ends)], 1, 0, -3);
		const filled = columns(surface);
		assert.equal(surface.baseY, -16);
		assert.ok(filled.columns.every((p) => p.topY >= surface.baseY));
		const low = filled.columns.find((p) => p.x === -5 && p.z === -21);
		const high = filled.columns.find((p) => p.x === -5 && p.z === -1);
		assert.ok(low && high && high.topY > low.topY);
		assert.equal(
			filled.blockCount,
			filled.columns.reduce((n, p) => n + p.topY - surface.baseY + 1, 0),
		);
	}
});

test("overlapping boxes keep the highest top and count each block only once", () => {
	const low = line([0.5, 10.5, 0.5], [0.5, 10.5, 20.5]);
	const high = line([0.5, 15.5, 0.5], [0.5, 15.5, 20.5]);
	const surface = createFlatSurface([low, high, high], 2, 0, -5);
	const filled = columns(surface);
	assert.equal(filled.columns.length, 105);
	assert.ok(filled.columns.every((p) => p.topY === 15));
	assert.equal(filled.blockCount, 105 * 11);
});

test("500,000 unique blocks are accepted, larger volumes stop before block expansion", () => {
	const exact = columns(rectangle(100, 100, 50, 0), 500000);
	assert.equal(exact.blockCount, 500000);
	assert.equal(exact.exceeded, false);
	const over = columns(rectangle(100, 100, 51, 0), 500000);
	assert.equal(over.exceeded, true);
	assert.ok(over.blockCount > 500000);
	assert.ok(over.columns.length < 10000);
	assert.equal(columns(rectangle(2, 2, 10, 0), 0).exceeded, true);
});

test("coarse preview size is independent of width and height", () => {
	const curve = line([0.5, 64, 0.5], [0.5, 64, 100.5]);
	const small = createFlatSurface([curve], 1, 0, -1);
	const huge = createFlatSurface([curve], 100, 30, -100);
	assert.equal(small.tops.length, 50);
	assert.equal(flatPreviewTriangles(small).length, 25 * 12);
	assert.equal(
		flatPreviewTriangles(small).length,
		flatPreviewTriangles(huge).length,
	);
});

test("scanlines match barycentric coverage on sloping, diagonal, overlapping triangles", () => {
	const surface = {
		baseY: -10,
		tops: [
			[
				[-5.2, 2, -3.1],
				[7.4, 8, 1.9],
				[1.3, 6, 12.1],
			],
			[
				[9.1, 4, 0.3],
				[-3.3, 10, 5.7],
				[5.2, 2, 10.6],
			],
		],
		yaws: [0, 90],
	};
	const actual = new Map(
		columns(surface).columns.map((p) => [p.x + "," + p.z, p.topY]),
	);
	const expected = new Map();
	for (let x = -8; x < 12; x++)
		for (let z = -8; z < 15; z++) {
			for (const [a, b, c] of surface.tops) {
				const det =
					(b[2] - c[2]) * (a[0] - c[0]) +
					(c[0] - b[0]) * (a[2] - c[2]);
				const u =
					((b[2] - c[2]) * (x + 0.5 - c[0]) +
						(c[0] - b[0]) * (z + 0.5 - c[2])) /
					det;
				const v =
					((c[2] - a[2]) * (x + 0.5 - c[0]) +
						(a[0] - c[0]) * (z + 0.5 - c[2])) /
					det;
				if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) continue;
				const top =
					Math.floor(
						u * a[1] + v * b[1] + (1 - u - v) * c[1] + 1e-7,
					) - 1;
				const key = x + "," + z;
				expected.set(
					key,
					Math.max(expected.get(key) ?? -Infinity, top),
				);
			}
		}
	assert.deepEqual(actual, expected);
});

test("wide sharp curves and crossings produce unique, finite columns", () => {
	const curves = [
		new BezierCurve3D(
			[0.5, 64, 0.5],
			[40.5, 68, 0.5],
			[-40.5, 60, 30.5],
			[0.5, 64, 30.5],
		),
		line([-20.5, 70, 15.5], [20.5, 70, 15.5]),
	];
	const surface = createFlatSurface(curves, 20, 0, -10);
	const filled = columns(surface);
	assert.ok(filled.columns.length > 0);
	assert.equal(
		new Set(filled.columns.map((p) => p.x + "," + p.z)).size,
		filled.columns.length,
	);
	assert.ok(
		filled.columns.every(
			(p) => Number.isFinite(p.topY) && p.topY >= surface.baseY,
		),
	);
});

test("empty and zero-length paths do not generate invalid geometry", () => {
	assert.equal(columns(createFlatSurface([], 5, 0, -5)).blockCount, 0);
	const curve = line([1, 2, 3], [1, 2, 3]);
	assert.equal(columns(createFlatSurface([curve], 5, 0, -5)).blockCount, 0);
});
