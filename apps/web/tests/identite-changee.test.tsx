import { asSession } from "@tacita/client-core/testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BandeauIdentite } from "../components/conversation/BandeauIdentite";

function monter(initiales: string[]) {
  let changees = initiales;
  const confirmIdentityOf = vi.fn(async (userId: string) => {
    changees = changees.filter((id) => id !== userId);
  });
  const onConfirmee = vi.fn();
  render(
    <BandeauIdentite
      session={asSession({
        client: {},
        identitesChangees: async () => changees,
        surChangementIdentite: () => () => {},
        confirmIdentityOf,
      })}
      roomId="!s"
      version={0}
      nomDe={() => "Bob"}
      onConfirmee={onConfirmee}
    />,
  );
  return { confirmIdentityOf, onConfirmee };
}

describe("bandeau de changement d'identité", () => {
  it("nomme la personne avec son identifiant, et ne rouvre l'envoi qu'après confirmation", async () => {
    const { confirmIdentityOf, onConfirmee } = monter(["@bob:tacita.test"]);
    expect(await screen.findByText(/Bob \(@bob\) a changé/)).toBeTruthy();
    expect(onConfirmee).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Vérifier" }));
    fireEvent.click(await screen.findByText("C'est bien elle ou lui"));
    await waitFor(() => expect(onConfirmee).toHaveBeenCalledOnce());
    expect(confirmIdentityOf).toHaveBeenCalledWith("@bob:tacita.test");
    expect(screen.queryByText(/a changé/)).toBeNull();
  });

  it("ne rend rien quand tout est normal", async () => {
    const { onConfirmee } = monter([]);
    await Promise.resolve();
    expect(screen.queryByText(/a changé/)).toBeNull();
    expect(onConfirmee).not.toHaveBeenCalled();
  });
});
