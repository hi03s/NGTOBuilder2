import { NGTLog } from "jp.ngt.ngtlib.io";
import { RTMCore } from "jp.ngt.rtm";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
import { Minecraft } from "net.minecraft.client";
import { Gui } from "net.minecraft.client.gui";
import { ResourceLocation } from "net.minecraft.util";
import { GL11, GL13, GL14 } from "org.lwjgl.opengl";
import { BufferUtils } from "org.lwjgl";
import { RTMApiCompatClient } from "@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompatClient";
import { NGTO_TOOLS, wheelLayout } from "./NGTOTools";

// Wheel rendering and GL state isolation adapted from NGTOToolGui.
const GUI_TILE_SIZE = 16;
const GUI_TOOL_FRAME_SIZE = 32;
const GUI_DRAW_TEXTURE_SIZE = 256;
const toolGui = new Gui();
let guiFogDiagnosticReported = false;
let guiRenderingDisabled = false;
let guiRestoreDiagnosticReported = false;
const guiProjectionMatrix = BufferUtils.createFloatBuffer(16);
const guiModelViewMatrix = BufferUtils.createFloatBuffer(16);
const guiTextureMatrix = BufferUtils.createFloatBuffer(16);
const guiIconTextureMatrix = BufferUtils.createFloatBuffer(16);
const guiColorBuffer = BufferUtils.createFloatBuffer(16);
const guiColorMaskBuffer = BufferUtils.createByteBuffer(16);
function drawGuiRect(
	left: number,
	top: number,
	right: number,
	bottom: number,
	color: number,
): void {
	// Gui.drawRect changes the GlStateManager cache and leaves blending disabled.
	// Use the already isolated GUI attributes and restore white textured drawing.
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL11.glEnable(GL11.GL_BLEND);
	GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
	GL11.glColor4f(
		((color >> 16) & 255) / 255,
		((color >> 8) & 255) / 255,
		(color & 255) / 255,
		((color >>> 24) & 255) / 255,
	);
	GL11.glBegin(GL11.GL_QUADS);
	try {
		GL11.glVertex3f(left, bottom, 0);
		GL11.glVertex3f(right, bottom, 0);
		GL11.glVertex3f(right, top, 0);
		GL11.glVertex3f(left, top, 0);
	} finally {
		GL11.glEnd();
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glColor4f(1, 1, 1, 1);
	}
}

function drawWheelSector(
	cx: number,
	cy: number,
	inner: number,
	outer: number,
	start: number,
	end: number,
	color: number,
): void {
	const steps = Math.max(1, Math.ceil((end - start) / (Math.PI / 36)));
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL11.glEnable(GL11.GL_BLEND);
	GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
	GL11.glColor4f(
		((color >> 16) & 255) / 255,
		((color >> 8) & 255) / 255,
		(color & 255) / 255,
		((color >>> 24) & 255) / 255,
	);
	GL11.glBegin(GL11.GL_QUADS);
	try {
		for (let i = 0; i < steps; i++) {
			const a = start + ((end - start) * i) / steps;
			const b = start + ((end - start) * (i + 1)) / steps;
			GL11.glVertex3f(
				cx + Math.sin(a) * inner,
				cy - Math.cos(a) * inner,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(a) * outer,
				cy - Math.cos(a) * outer,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(b) * outer,
				cy - Math.cos(b) * outer,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(b) * inner,
				cy - Math.cos(b) * inner,
				0,
			);
		}
	} finally {
		GL11.glEnd();
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glColor4f(1, 1, 1, 1);
	}
}

function saveGuiMatrix(matrix: number, buffer: java.nio.FloatBuffer): void {
	buffer.clear();
	GL11.glGetFloat(matrix, buffer);
	buffer.rewind();
}

let guiToolName = "";

function getScaledGuiSize(mc: Minecraft): [number, number] {
	let scale = 1;
	let requestedScale = mc.gameSettings.guiScale;
	if (requestedScale === 0) requestedScale = 1000;
	while (
		scale < requestedScale &&
		mc.displayWidth / (scale + 1) >= 320 &&
		mc.displayHeight / (scale + 1) >= 240
	)
		scale++;
	if (mc.fontRenderer.getUnicodeFlag() && scale % 2 !== 0 && scale !== 1)
		scale--;
	return [
		Math.ceil(mc.displayWidth / scale),
		Math.ceil(mc.displayHeight / scale),
	];
}

function drawToolGuiIcon(
	width: number,
	icon: ResourceLocation,
	x?: number,
	y?: number,
): void {
	NGTUtilClient.bindTexture(icon);
	// FontRenderer leaves its text color active; icons must use their own colors.
	GL11.glColor4f(1, 1, 1, 1);
	GL13.glActiveTexture(GL13.GL_TEXTURE0);
	saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiIconTextureMatrix);
	GL11.glMatrixMode(GL11.GL_TEXTURE);
	try {
		GL11.glLoadIdentity();
		GL11.glScalef(
			GUI_DRAW_TEXTURE_SIZE / GUI_TILE_SIZE,
			GUI_DRAW_TEXTURE_SIZE / GUI_TILE_SIZE,
			1,
		);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
		toolGui.drawTexturedModalRect(
			x === undefined
				? Math.max(0, width - GUI_TOOL_FRAME_SIZE) + GUI_TILE_SIZE / 2
				: x,
			y === undefined ? GUI_TILE_SIZE / 2 : y,
			0,
			0,
			GUI_TILE_SIZE,
			GUI_TILE_SIZE,
		);
	} finally {
		GL13.glActiveTexture(GL13.GL_TEXTURE0);
		GL11.glMatrixMode(GL11.GL_TEXTURE);
		GL11.glLoadMatrix(guiIconTextureMatrix);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
	}
}

function guiGLState(): string {
	return `mode=${GL11.glGetInteger(GL11.GL_MATRIX_MODE)}, activeTexture=${GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE)}, modelViewDepth=${GL11.glGetInteger(GL11.GL_MODELVIEW_STACK_DEPTH)}, projectionDepth=${GL11.glGetInteger(GL11.GL_PROJECTION_STACK_DEPTH)}, textureDepth=${GL11.glGetInteger(GL11.GL_TEXTURE_STACK_DEPTH)}, attribDepth=${GL11.glGetInteger(GL11.GL_ATTRIB_STACK_DEPTH)}`;
}

const GUI_GL_CAPABILITIES = [
	GL11.GL_LIGHTING,
	GL11.GL_FOG,
	GL11.GL_CULL_FACE,
	GL11.GL_ALPHA_TEST,
	GL11.GL_DEPTH_TEST,
	GL11.GL_BLEND,
];

function saveGuiAttributes(activeTexture: number) {
	saveGuiMatrix(GL11.GL_CURRENT_COLOR, guiColorBuffer);
	guiColorMaskBuffer.clear();
	GL11.glGetBoolean(GL11.GL_COLOR_WRITEMASK, guiColorMaskBuffer);
	const state = {
		activeTexture,
		enabled: GUI_GL_CAPABILITIES.map((cap) => GL11.glIsEnabled(cap)),
		alphaFunc: GL11.glGetInteger(GL11.GL_ALPHA_TEST_FUNC),
		alphaRef: GL11.glGetFloat(GL11.GL_ALPHA_TEST_REF),
		depthFunc: GL11.glGetInteger(GL11.GL_DEPTH_FUNC),
		depthWrite: GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK),
		blend: [
			GL14.GL_BLEND_SRC_RGB,
			GL14.GL_BLEND_DST_RGB,
			GL14.GL_BLEND_SRC_ALPHA,
			GL14.GL_BLEND_DST_ALPHA,
		].map((p) => GL11.glGetInteger(p)),
		color: [0, 1, 2, 3].map((i) => guiColorBuffer.get(i)),
		colorWrite: [0, 1, 2, 3].map((i) => guiColorMaskBuffer.get(i) !== 0),
		textureUnits: [GL13.GL_TEXTURE0, GL13.GL_TEXTURE1],
		textureEnabled: [] as boolean[],
		textureBinding: [] as number[],
		textureEnv: [] as number[],
		textureCoords: [] as number[][],
	};
	try {
		for (let unit = 0; unit < 2; unit++) {
			GL13.glActiveTexture(state.textureUnits[unit]);
			state.textureEnabled.push(GL11.glIsEnabled(GL11.GL_TEXTURE_2D));
			state.textureBinding.push(
				GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D),
			);
			state.textureEnv.push(
				GL11.glGetTexEnvi(
					GL11.GL_TEXTURE_ENV,
					GL11.GL_TEXTURE_ENV_MODE,
				),
			);
			saveGuiMatrix(GL11.GL_CURRENT_TEXTURE_COORDS, guiColorBuffer);
			state.textureCoords.push(
				[0, 1, 2, 3].map((i) => guiColorBuffer.get(i)),
			);
		}
	} finally {
		GL13.glActiveTexture(activeTexture);
	}
	return state;
}

function setGuiCapability(capability: number, enabled: boolean): void {
	if (enabled) GL11.glEnable(capability);
	else GL11.glDisable(capability);
}

function restoreGuiTextureCoordinates(unit: number, coords: number[]): void {
	if (unit === GL13.GL_TEXTURE0) {
		// glTexCoord4f targets the base texture, and Angelica redirects it.
		GL11.glTexCoord4f(coords[0], coords[1], coords[2], coords[3]);
	} else if (coords[2] === 0 && coords[3] === 1) {
		// Minecraft's 2D lightmap needs only S/T. Angelica 2.2.34 redirects
		// this entry point, but not the legacy glMultiTexCoord4f function.
		GL13.glMultiTexCoord2f(unit, coords[0], coords[1]);
	} else {
		// Preserve nonstandard R/Q values on compatibility-profile contexts.
		GL13.glMultiTexCoord4f(
			unit,
			coords[0],
			coords[1],
			coords[2],
			coords[3],
		);
	}
}

function restoreGuiAttributes(
	state: ReturnType<typeof saveGuiAttributes>,
): void {
	for (let i = 0; i < GUI_GL_CAPABILITIES.length; i++)
		setGuiCapability(GUI_GL_CAPABILITIES[i], state.enabled[i]);
	GL11.glAlphaFunc(state.alphaFunc, state.alphaRef);
	GL11.glDepthFunc(state.depthFunc);
	GL11.glDepthMask(state.depthWrite);
	GL11.glColorMask(
		state.colorWrite[0],
		state.colorWrite[1],
		state.colorWrite[2],
		state.colorWrite[3],
	);
	GL14.glBlendFuncSeparate(
		state.blend[0],
		state.blend[1],
		state.blend[2],
		state.blend[3],
	);
	GL11.glColor4f(
		state.color[0],
		state.color[1],
		state.color[2],
		state.color[3],
	);
	for (let unit = 0; unit < 2; unit++) {
		GL13.glActiveTexture(state.textureUnits[unit]);
		setGuiCapability(GL11.GL_TEXTURE_2D, state.textureEnabled[unit]);
		GL11.glBindTexture(GL11.GL_TEXTURE_2D, state.textureBinding[unit]);
		GL11.glTexEnvi(
			GL11.GL_TEXTURE_ENV,
			GL11.GL_TEXTURE_ENV_MODE,
			state.textureEnv[unit],
		);
		restoreGuiTextureCoordinates(
			state.textureUnits[unit],
			state.textureCoords[unit],
		);
	}
	GL13.glActiveTexture(state.activeTexture);
	// 1.12.2 also caches these states; restoring only the driver would leave
	// its texture/lighting cache inconsistent with subsequent rail rendering.
	const version = String(RTMCore.VERSION);
	if (version.indexOf("1.7.10") < 0 && version.indexOf("KaizPatch") < 0)
		RTMApiCompatClient.syncGuiGLState(state);
}

function stopGuiOnGLError(stage: string): boolean {
	const error = GL11.glGetError();
	if (error === GL11.GL_NO_ERROR) return false;
	guiRenderingDisabled = true;
	NGTLog.debug(
		`[NGTO Builder2 GUI] tool=${guiToolName} build=gui-gl-state-v3 disabled: stage=${stage}, error=${error}, ${guiGLState()}`,
	);
	// Drain only this error batch; diagnostics retain the codes rather than
	// repeatedly flooding Minecraft's Post render check every frame.
	for (let i = 0; i < 7; i++) {
		const next = GL11.glGetError();
		if (next === GL11.GL_NO_ERROR) break;
		NGTLog.debug(
			`[NGTO Builder2 GUI] tool=${guiToolName} stage=${stage}, error=${next}`,
		);
	}
	return true;
}

function renderSharedGui(
	overlay: (width: number, height: number) => void,
): void {
	if (guiRenderingDisabled) return;
	guiToolName = "tool wheel";
	// An entry error belongs to earlier world/preview rendering, not this GUI.
	if (stopGuiOnGLError("entry-before-gui")) return;
	const mc = NGTUtilClient.getMinecraft();
	const size = getScaledGuiSize(mc);
	const width = size[0];
	const height = size[1];
	const worldFog = GL11.glIsEnabled(GL11.GL_FOG);
	const previousActiveTexture = GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE);
	const previousMatrixMode = GL11.glGetInteger(GL11.GL_MATRIX_MODE);
	const entryGLState = !guiRestoreDiagnosticReported ? guiGLState() : "";
	// Projection/texture stacks can already be full inside RTM's renderer.
	// Snapshot matrices without pushing onto (or popping) its stacks.
	saveGuiMatrix(GL11.GL_PROJECTION_MATRIX, guiProjectionMatrix);
	saveGuiMatrix(GL11.GL_MODELVIEW_MATRIX, guiModelViewMatrix);
	const attributes = saveGuiAttributes(previousActiveTexture);
	if (stopGuiOnGLError("save-attributes")) return;
	GL13.glActiveTexture(GL13.GL_TEXTURE1);
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL13.glActiveTexture(GL13.GL_TEXTURE0);
	saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiTextureMatrix);
	GL11.glMatrixMode(GL11.GL_PROJECTION);
	GL11.glLoadIdentity();
	GL11.glOrtho(0, width, height, 0, 1000, 3000);
	GL11.glMatrixMode(GL11.GL_MODELVIEW);
	GL11.glLoadIdentity();
	GL11.glTranslatef(0, 0, -1001);
	GL11.glMatrixMode(GL11.GL_TEXTURE);
	GL11.glLoadIdentity();
	GL11.glMatrixMode(GL11.GL_MODELVIEW);
	try {
		if (stopGuiOnGLError("setup-matrices")) return;
		GL11.glDisable(GL11.GL_LIGHTING);
		// This screen projection uses eye-space z=-1001. World fog would
		// replace GUI RGB with the sky color while still writing its depth.
		// The world's fog state is restored explicitly after drawing.
		GL11.glDisable(GL11.GL_FOG);
		if (!guiFogDiagnosticReported) {
			guiFogDiagnosticReported = true;
			NGTLog.debug(
				`[NGTO Builder2 GUI] tool=${guiToolName} build=gui-gl-state-v3 fog isolated: worldFog=${worldFog}, guiFog=${GL11.glIsEnabled(GL11.GL_FOG)}, size=${width}x${height}, ${guiGLState()}`,
			);
		}
		GL11.glDisable(GL11.GL_CULL_FACE);
		GL11.glEnable(GL11.GL_ALPHA_TEST);
		GL11.glAlphaFunc(GL11.GL_GREATER, 0.01);
		GL11.glEnable(GL11.GL_DEPTH_TEST);
		GL11.glDepthFunc(GL11.GL_ALWAYS);
		GL11.glDepthMask(true);
		GL11.glColorMask(true, true, true, true);
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glTexEnvi(
			GL11.GL_TEXTURE_ENV,
			GL11.GL_TEXTURE_ENV_MODE,
			GL11.GL_MODULATE,
		);
		GL11.glEnable(GL11.GL_BLEND);
		GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
		GL11.glColor4f(1, 1, 1, 1);
		if (stopGuiOnGLError("setup-attributes")) return;
		overlay(width, height);
		stopGuiOnGLError("wheel");
	} finally {
		try {
			GL11.glMatrixMode(GL11.GL_MODELVIEW);
			GL11.glLoadMatrix(guiModelViewMatrix);
			GL11.glMatrixMode(GL11.GL_PROJECTION);
			GL11.glLoadMatrix(guiProjectionMatrix);
			GL13.glActiveTexture(GL13.GL_TEXTURE0);
			GL11.glMatrixMode(GL11.GL_TEXTURE);
			GL11.glLoadMatrix(guiTextureMatrix);
			stopGuiOnGLError("restore-matrices");
			restoreGuiAttributes(attributes);
		} finally {
			GL13.glActiveTexture(previousActiveTexture);
			GL11.glMatrixMode(previousMatrixMode);
		}
		stopGuiOnGLError("restore-attributes");
		if (!guiRestoreDiagnosticReported) {
			guiRestoreDiagnosticReported = true;
			NGTLog.debug(
				`[NGTO Builder2 GUI] tool=${guiToolName} build=gui-gl-state-v3 restored: entry={${entryGLState}}, exit={${guiGLState()}}`,
			);
		}
	}
}

export class NGTOToolGui {
	// AE removes backslashes while expanding includes, including Unicode escapes.
	private static text(hex: string): string {
		return String.fromCharCode.apply(
			null,
			hex.split(" ").map((unit) => parseInt(unit, 16)),
		);
	}
	static renderWheel(
		selected: number,
		choose: (width: number, height: number) => number,
	): boolean {
		renderSharedGui((width, height) => {
			selected = choose(width, height);
			drawGuiRect(0, 0, width, height, -2013265920);
			const layout = wheelLayout(width, height);
			const cx = width / 2,
				cy = height / 2;
			const sectorAngle = (Math.PI * 2) / NGTO_TOOLS.length;
			for (let i = 0; i < NGTO_TOOLS.length; i++) {
				const start = (i - 0.5) * sectorAngle;
				drawWheelSector(
					cx,
					cy,
					layout.inner,
					layout.outer,
					start,
					start + sectorAngle,
					i === selected ? -1440088065 : -1728053248,
				);
			}
			// Inner/outer circular outlines and radial dividers.
			drawWheelSector(
				cx,
				cy,
				layout.inner,
				layout.inner + 1,
				0,
				Math.PI * 2,
				0x66ffffff,
			);
			drawWheelSector(
				cx,
				cy,
				layout.outer - 1,
				layout.outer,
				0,
				Math.PI * 2,
				0x66ffffff,
			);
			for (let i = 0; i < NGTO_TOOLS.length; i++) {
				const angle = (i - 0.5) * sectorAngle;
				drawWheelSector(
					cx,
					cy,
					layout.inner,
					layout.outer,
					angle - 0.006,
					angle + 0.006,
					0x66ffffff,
				);
			}
			const font = NGTUtilClient.getMinecraft().fontRenderer;
			for (let i = 0; i < NGTO_TOOLS.length; i++) {
				const angle = i * sectorAngle;
				const x = Math.round(cx + Math.sin(angle) * layout.label);
				const y = Math.round(cy - Math.cos(angle) * layout.label);
				const item = NGTO_TOOLS[i];
				const textWidth = font.getStringWidth(item.name);
				drawToolGuiIcon(
					width,
					new ResourceLocation(
						"minecraft",
						"textures/ngtobuilder2/" + item.icon,
					),
					x - 8,
					y - 11,
				);
				RTMApiCompatClient.drawGuiTextWithShadow(
					item.name,
					Math.round(x - textWidth / 2),
					y + 10,
					i === selected ? 0xffff55 : 0xffffff,
				);
			}
			const centerLabel = NGTOToolGui.text("5909 66f4 306a 3057"); // 変更なし
			RTMApiCompatClient.drawGuiTextWithShadow(
				centerLabel,
				Math.round(cx - font.getStringWidth(centerLabel) / 2),
				Math.round(cy - 4),
				0xffffff,
			);
			// 左クリック・TAB解除で決定 / マウス・←→で選択
			const hint = NGTOToolGui.text(
				"5de6 30af 30ea 30c3 30af 30fb 54 41 42 89e3 9664 3067 6c7a 5b9a 20 2f 20 30de 30a6 30b9 30fb 2190 2192 3067 9078 629e",
			);
			RTMApiCompatClient.drawGuiTextWithShadow(
				hint,
				Math.round((width - font.getStringWidth(hint)) / 2),
				height - 17,
				0xffffff,
			);
		});
		return !guiRenderingDisabled;
	}
}
