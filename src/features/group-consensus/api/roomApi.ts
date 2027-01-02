import {CreateRoomResponseSchema} from '@contracts';
import type {CreateRoomResponse} from '@contracts';
import {bffGuestSignIn, bffRequest} from '@shared/lib/bff';

export const createRoom = async (room: {
  cityId: string | null;
  providerNames: string[];
}): Promise<CreateRoomResponse> =>
  CreateRoomResponseSchema.parse(
    await bffRequest('/v1/rooms', {
      method: 'POST',
      body: {
        providerNames: room.providerNames,
        ...(room.cityId === null ? {} : {cityId: room.cityId}),
      },
    }),
  );

// A guest gets a session for the room of the link, with no account.
export const signInAsGuest = (roomId: string): Promise<void> =>
  bffGuestSignIn(roomId);
