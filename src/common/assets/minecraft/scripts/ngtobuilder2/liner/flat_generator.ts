import {
	BezierCurve3D,
	Pos,
} from "../../lib_hi03toolkit_1_0/lib_BezierCurve3D";

export type FlatTriangle = [Pos, Pos, Pos];
export type FlatSurface = {
	baseY: number;
	tops: FlatTriangle[];
	yaws: number[];
};
export type FlatColumn = { x: number; z: number; topY: number; yaw: number };
export type FlatColumns = {
	columns: FlatColumn[];
	blockCount: number;
	exceeded: boolean;
};

/** Four-metre boxes, sharing cross sections. Only the centreline is sampled densely. */
export function createFlatSurface(
	curves: BezierCurve3D[],
	halfWidth: number,
	surfaceOffset: number,
	depth: number,
): FlatSurface {
	const paths: Pos[][] = [];
	let baseY = Infinity;
	for (let c = 0; c < curves.length; c++) {
		const curve = curves[c];
		const split = Math.max(1, Math.ceil(curve.getLength() * 2));
		const nodes: Pos[] = [curve.getPoint(split, 0)];
		let previous = nodes[0];
		let remaining = 4;
		for (let i = 0; i <= split; i++) {
			const point = curve.getPoint(split, i);
			baseY = Math.min(
				baseY,
				point[1] + depth,
				point[1] + surfaceOffset + 1,
			);
			let dx = point[0] - previous[0];
			let dy = point[1] - previous[1];
			let dz = point[2] - previous[2];
			let distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
			while (distance >= remaining && distance > 1e-9) {
				const t = remaining / distance;
				previous = [
					previous[0] + dx * t,
					previous[1] + dy * t,
					previous[2] + dz * t,
				];
				nodes.push(previous);
				dx = point[0] - previous[0];
				dy = point[1] - previous[1];
				dz = point[2] - previous[2];
				distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
				remaining = 4;
			}
			remaining -= distance;
			previous = point;
		}
		const end = curve.getPoint(1, 1);
		const last = nodes[nodes.length - 1];
		if (
			Math.abs(last[0] - end[0]) +
				Math.abs(last[1] - end[1]) +
				Math.abs(last[2] - end[2]) >
			1e-7
		)
			nodes.push(end);
		paths.push(nodes);
	}
	if (!isFinite(baseY)) return { baseY: 0, tops: [], yaws: [] };
	baseY = Math.floor(baseY);
	const tops: FlatTriangle[] = [];
	const yaws: number[] = [];
	const radius = Math.max(0, halfWidth) + 0.5;
	for (let c = 0; c < paths.length; c++) {
		const nodes = paths[c];
		const left: Pos[] = [],
			right: Pos[] = [];
		for (let i = 0; i < nodes.length; i++) {
			const a = nodes[Math.max(0, i - 1)],
				b = nodes[Math.min(nodes.length - 1, i + 1)];
			let dx = b[0] - a[0],
				dz = b[2] - a[2];
			const length = Math.sqrt(dx * dx + dz * dz);
			if (length > 1e-9) {
				dx /= length;
				dz /= length;
			} else {
				dx = 0;
				dz = 1;
			}
			// Include half a block at the two ends, like the old one-block slices.
			const cap = i === 0 ? -0.5 : i === nodes.length - 1 ? 0.5 : 0;
			const x = nodes[i][0] + dx * cap,
				z = nodes[i][2] + dz * cap;
			const y = Math.max(baseY + 1, nodes[i][1] + surfaceOffset + 1);
			left.push([x - dz * radius, y, z + dx * radius]);
			right.push([x + dz * radius, y, z - dx * radius]);
		}
		for (let i = 0; i + 1 < nodes.length; i++) {
			const yaw =
				(Math.atan2(
					nodes[i + 1][0] - nodes[i][0],
					nodes[i + 1][2] - nodes[i][2],
				) *
					180) /
				Math.PI;
			tops.push(
				[left[i], right[i], right[i + 1]],
				[left[i], right[i + 1], left[i + 1]],
			);
			yaws.push(yaw, yaw);
		}
	}
	return { baseY, tops, yaws };
}

/** Rasterize top faces into unique columns; overlaps keep the highest top. */
export function fillFlatColumns(
	surface: FlatSurface,
	limit: number,
): FlatColumns {
	const columns: FlatColumn[] = [];
	const indices: { [key: string]: number } = {};
	let blockCount = 0;
	for (let i = 0; i < surface.tops.length; i++) {
		const triangle = surface.tops[i];
		const a = triangle[0],
			b = triangle[1],
			c = triangle[2];
		const determinant =
			(b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
		if (Math.abs(determinant) < 1e-9) continue;
		const slopeX =
			((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) /
			determinant;
		const slopeZ =
			((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) /
			determinant;
		const minZ = Math.ceil(Math.min(a[2], b[2], c[2]) - 0.5 - 1e-7);
		const maxZ = Math.floor(Math.max(a[2], b[2], c[2]) - 0.5 + 1e-7);
		for (let z = minZ; z <= maxZ; z++) {
			const sampleZ = z + 0.5;
			let minX = Infinity,
				maxX = -Infinity;
			for (let edge = 0; edge < 3; edge++) {
				const p = triangle[edge],
					q = triangle[(edge + 1) % 3];
				if (
					sampleZ < Math.min(p[2], q[2]) - 1e-7 ||
					sampleZ > Math.max(p[2], q[2]) + 1e-7
				)
					continue;
				if (Math.abs(q[2] - p[2]) < 1e-9) {
					minX = Math.min(minX, p[0], q[0]);
					maxX = Math.max(maxX, p[0], q[0]);
				} else {
					const x =
						p[0] +
						((q[0] - p[0]) * (sampleZ - p[2])) / (q[2] - p[2]);
					minX = Math.min(minX, x);
					maxX = Math.max(maxX, x);
				}
			}
			for (
				let x = Math.ceil(minX - 0.5 - 1e-7);
				x <= Math.floor(maxX - 0.5 + 1e-7);
				x++
			) {
				const topY = Math.max(
					surface.baseY,
					Math.floor(
						a[1] +
							slopeX * (x + 0.5 - a[0]) +
							slopeZ * (sampleZ - a[2]) +
							1e-7,
					) - 1,
				);
				const key = x + "," + z;
				const index = indices[key];
				if (index === undefined) {
					indices[key] = columns.length;
					columns.push({ x, z, topY, yaw: surface.yaws[i] });
					blockCount += topY - surface.baseY + 1;
				} else if (topY > columns[index].topY) {
					blockCount += topY - columns[index].topY;
					columns[index].topY = topY;
					columns[index].yaw = surface.yaws[i];
				}
				if (blockCount > limit)
					return { columns, blockCount, exceeded: true };
			}
		}
	}
	return { columns, blockCount, exceeded: false };
}

/** Preview the same boxes without enumerating any blocks. */
export function flatPreviewTriangles(surface: FlatSurface): FlatTriangle[] {
	const result: FlatTriangle[] = [];
	for (let i = 0; i < surface.tops.length; i += 2) {
		const first = surface.tops[i],
			second = surface.tops[i + 1];
		const top = [first[0], first[1], first[2], second[2]];
		result.push(first, second);
		const bottom: Pos[] = top.map(
			(p) => [p[0], surface.baseY, p[2]] as Pos,
		);
		result.push(
			[bottom[2], bottom[1], bottom[0]],
			[bottom[3], bottom[2], bottom[0]],
		);
		for (let edge = 0; edge < 4; edge++) {
			const next = (edge + 1) % 4;
			result.push(
				[top[edge], bottom[edge], bottom[next]],
				[top[edge], bottom[next], top[next]],
			);
		}
	}
	return result;
}
