import { RTMCore } from "jp.ngt.rtm";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { NGTUtilClient, MCWrapperClient } from "jp.ngt.ngtlib.util";
import { GuiScreen } from "net.minecraft.client.gui";
import { ICommandSender } from "net.minecraft.command";
import { Keyboard, Mouse } from "org.lwjgl.input";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_hi03toolkit_1_0/lib_RTMApiCompat";
import { NGTOBuilderUtil } from "../lib_hi03toolkit_1_0/lib_NGTOBuilderUtil";
import { NGTOToolGui } from "./NGTOToolGui";
import {
	NGTO_TOOLS,
	toolIndex,
	wheelIndex,
	wheelLayout,
	isToolBusy,
	toolText,
} from "./NGTOTools";

declare const Java: {
	extend(type: unknown, overrides: unknown): new () => GuiScreen;
};
let wheelActive = false;
let wheelReleased = false;
let wheelDisabled = false;
let closeLegacyScreen: (() => void) | null = null;
let legacyWheel: (() => boolean) | null = null;

/** SRBX-style TAB wheel. Only the server changes the vehicle's model. */
export class NGTOToolWheel {
	static update(entity: EntityVehicle, primaryPass: boolean): boolean {
		try {
			return NGTOToolWheel.updateWheel(entity, primaryPass);
		} catch (error) {
			const details = error as { stack?: string } | null;
			if (closeLegacyScreen) closeLegacyScreen();
			wheelActive = false;
			legacyWheel = null;
			wheelReleased = true;
			wheelDisabled = true;
			NGTLog.debug(
				"[NGTO Builder2 wheel] update failed: " +
					String(error) +
					" " +
					(details && details.stack ? String(details.stack) : ""),
			);
			return false;
		}
	}

	private static updateWheel(
		entity: EntityVehicle,
		primaryPass: boolean,
	): boolean {
		const data = entity.getResourceState().getDataMap();
		const player = MCWrapperClient.getPlayer();
		if (
			!player ||
			String(player.getEntityId()) !==
				String(data.getString("hostPlayerEntityId"))
		)
			return false;
		const mc = NGTUtilClient.getMinecraft();
		if (legacyWheel) return !primaryPass || legacyWheel();
		if (wheelActive) return true;
		if (wheelReleased || data.getBoolean("ngtoWheelInputBlocked")) {
			const keys = [
				Keyboard.KEY_TAB,
				Keyboard.KEY_LEFT,
				Keyboard.KEY_RIGHT,
				Keyboard.KEY_RETURN,
				Keyboard.KEY_Z,
				Keyboard.KEY_Q,
			];
			for (let i = 0; i < keys.length; i++)
				if (Keyboard.isKeyDown(keys[i])) return true;
			if (Mouse.isButtonDown(0) || Mouse.isButtonDown(1)) return true;
			wheelReleased = false;
			data.setBoolean("ngtoWheelInputBlocked", false, 1);
		}
		if (data.getString("ngtoToolSwitchRequest")) return true;
		if (
			wheelDisabled ||
			!primaryPass ||
			mc.currentScreen !== null ||
			!Keyboard.isKeyDown(Keyboard.KEY_TAB)
		)
			return false;
		if (data.getBoolean("isEndEdit")) return true;
		if (isToolBusy(data)) {
			wheelReleased = true;
			NGTLog.sendChatMessage(
				player as unknown as ICommandSender,
				toolText(
					"5b 4e 47 54 4f 20 42 75 69 6c 64 65 72 32 5d 20 751f 6210 30fb 55 6e 64 6f 30fb 8981 6c42 306e 51e6 7406 4e2d 306f 30c4 30fc 30eb 3092 5207 308a 66ff 3048 3089 308c 307e 305b 3093 3002",
				),
			);
			return true;
		}
		const legacy =
			String(RTMCore.VERSION).indexOf("1.7.10") >= 0 ||
			String(RTMCore.VERSION).indexOf("KaizPatch") >= 0;
		const current = toolIndex(
			legacy
				? (
						entity as unknown as { getModelName(): string }
					).getModelName()
				: RTMApiCompat.getToolModel(entity),
		);
		if (current < 0) return false;
		let selected = current;
		// LaunchWrapper on 1.7.10 may hide GuiScreen from Nashorn's adapter loader.
		if (legacy) {
			// GuiScreen is concrete on 1.7.10 and abstract on 1.12.2.
			const LegacyScreen = GuiScreen as unknown as new () => GuiScreen;
			const focusScreen = new LegacyScreen();
			closeLegacyScreen = () => {
				closeLegacyScreen = null;
				if (mc.currentScreen === focusScreen) {
					mc.displayGuiScreen(null as GuiScreen);
					mc.setIngameFocus();
				}
			};
			mc.displayGuiScreen(focusScreen);
			Mouse.setCursorPosition(
				Math.floor(mc.displayWidth / 2),
				Math.floor(mc.displayHeight / 2),
			);
			const startX = Mouse.getX(),
				startY = Mouse.getY();
			let previousX = startX,
				previousY = startY;
			let left = Keyboard.isKeyDown(Keyboard.KEY_LEFT);
			let right = Keyboard.isKeyDown(Keyboard.KEY_RIGHT);
			let clicked = Mouse.isButtonDown(0);
			legacyWheel = () => {
				const cancel =
					entity.isDead ||
					mc.currentScreen !== focusScreen ||
					data.getBoolean("isEndEdit") ||
					Keyboard.isKeyDown(Keyboard.KEY_ESCAPE);
				const tab = Keyboard.isKeyDown(Keyboard.KEY_TAB);
				const click = Mouse.isButtonDown(0);
				if (cancel || !tab || (click && !clicked)) {
					legacyWheel = null;
					if (closeLegacyScreen) closeLegacyScreen();
					wheelReleased = true;
					if (!cancel && selected !== current && !isToolBusy(data))
						NGTOBuilderUtil.sendJsonData(
							data,
							"ngtoToolSwitchRequest",
							{
								target: NGTO_TOOLS[selected].model,
							},
						);
					return true;
				}
				clicked = click;
				const x = Mouse.getX(),
					y = Mouse.getY();
				const nextLeft = Keyboard.isKeyDown(Keyboard.KEY_LEFT);
				const nextRight = Keyboard.isKeyDown(Keyboard.KEY_RIGHT);
				const visible = NGTOToolGui.renderWheel(
					selected,
					(width, height) => {
						if (x !== previousX || y !== previousY)
							selected = wheelIndex(
								((x - startX) * width) / mc.displayWidth,
								((startY - y) * height) / mc.displayHeight,
								current,
								wheelLayout(width, height).inner,
							);
						if (nextLeft && !left)
							selected =
								(selected + NGTO_TOOLS.length - 1) %
								NGTO_TOOLS.length;
						if (nextRight && !right)
							selected = (selected + 1) % NGTO_TOOLS.length;
						return selected;
					},
				);
				previousX = x;
				previousY = y;
				left = nextLeft;
				right = nextRight;
				if (!visible) throw new Error("GUI disabled after GL error");
				return true;
			};
			return legacyWheel();
		}
		let screen: GuiScreen = null;
		let done = false;
		const finish = (apply: boolean): void => {
			if (done) return;
			done = true;
			wheelActive = false;
			wheelReleased = true;
			if (
				apply &&
				selected !== current &&
				!entity.isDead &&
				!isToolBusy(data)
			)
				NGTOBuilderUtil.sendJsonData(data, "ngtoToolSwitchRequest", {
					target: NGTO_TOOLS[selected].model,
				});
			mc.displayGuiScreen(null as GuiScreen);
			mc.setIngameFocus();
		};
		let oldX = -1,
			oldY = -1;
		const draw = (mouseX: number, mouseY: number): void => {
			try {
				if (
					!NGTOToolGui.renderWheel(selected, (width, height) => {
						if (mouseX !== oldX || mouseY !== oldY)
							selected = wheelIndex(
								mouseX - width / 2,
								mouseY - height / 2,
								current,
								wheelLayout(width, height).inner,
							);
						oldX = mouseX;
						oldY = mouseY;
						return selected;
					})
				)
					throw new Error("GUI disabled after GL error");
			} catch (error) {
				wheelDisabled = true;
				NGTLog.debug(
					`[NGTO Builder2 wheel] draw failed: ${String(error)}`,
				);
				finish(false);
			}
		};
		const tick = (): void => {
			const host = MCWrapperClient.getPlayer();
			if (
				!host ||
				entity.isDead ||
				data.getBoolean("isEndEdit") ||
				String(data.getString("hostPlayerEntityId")) !==
					String(host.getEntityId())
			)
				finish(false);
			else if (!Keyboard.isKeyDown(Keyboard.KEY_TAB)) finish(true);
		};
		const key = (text: string, code: number): void => {
			if (code === Keyboard.KEY_ESCAPE) finish(false);
			else if (code === Keyboard.KEY_LEFT)
				selected =
					(selected + NGTO_TOOLS.length - 1) % NGTO_TOOLS.length;
			else if (code === Keyboard.KEY_RIGHT)
				selected = (selected + 1) % NGTO_TOOLS.length;
		};
		const click = (
			mouseX: number,
			mouseY: number,
			button: number,
		): void => {
			if (button !== 0 || done || !screen) return;
			selected = wheelIndex(
				mouseX - screen.width / 2,
				mouseY - screen.height / 2,
				current,
				wheelLayout(screen.width, screen.height).inner,
			);
			finish(true);
		};
		const closed = (): void => {
			wheelActive = false;
			wheelReleased = true;
		};
		try {
			// Mapped and SRG callback names are needed on both development and runtime jars.
			const Screen = Java.extend(GuiScreen, {
				drawScreen: draw,
				func_73863_a: draw,
				updateScreen: tick,
				func_73876_c: tick,
				keyTyped: key,
				func_73869_a: key,
				mouseClicked: click,
				func_73864_a: click,
				doesGuiPauseGame: () => false,
				func_73868_f: () => false,
				onGuiClosed: closed,
				func_146281_b: closed,
			});
			wheelActive = true;
			data.setBoolean("ngtoWheelInputBlocked", true, 0);
			screen = new Screen();
			mc.displayGuiScreen(screen);
			Mouse.setCursorPosition(
				Math.floor(mc.displayWidth / 2),
				Math.floor(mc.displayHeight / 2),
			);
		} catch (error) {
			wheelActive = false;
			wheelDisabled = true;
			wheelReleased = true;
			if (screen && mc.currentScreen === screen) finish(false);
			NGTLog.debug(`[NGTO Builder2 wheel] open failed: ${String(error)}`);
		}
		return true;
	}
}
