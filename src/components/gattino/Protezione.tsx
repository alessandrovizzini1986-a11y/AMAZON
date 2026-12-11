"use client";

import { Component, type ReactNode } from "react";
import { segnalaErrore } from "@/lib/erroreClient";

/** Se il gattino si rompe sparisce lui, non la pagina: l'errore va nel registro (api/errore-client). */
export class ProtezioneGattino extends Component<{ children: ReactNode }, { rotto: boolean }> {
  state = { rotto: false };
  static getDerivedStateFromError() { return { rotto: true }; }
  componentDidCatch(e: unknown) { segnalaErrore("gattino", e); }
  render() { return this.state.rotto ? null : this.props.children; }
}
