import { GuiItemMiniature } from "jp.ngt.mcte.gui";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
import { PartsRenderer } from "jp.ngt.rtm.render";
import { ResourceLocation } from "net.minecraft.util";

export class RTMApiCompatClient {
	static drawGuiTextWithShadow(
		text: string,
		x: number,
		y: number,
		color: number,
	): void {
		NGTUtilClient.getMinecraft().fontRenderer.drawStringWithShadow(
			text,
			x,
			y,
			color,
		);
	}

	static isMiniatureGui(screen: unknown): boolean {
		return screen instanceof GuiItemMiniature;
	}

	static getRendererWithScript(
		resource: ResourceLocation,
		...args: string[]
	): PartsRenderer {
		return PartsRenderer.getRendererWithScript(
			resource,
			...args,
		) as PartsRenderer;
	}
}
