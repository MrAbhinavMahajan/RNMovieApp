import {CreateRoomResponseSchema} from '@contracts';
import {bffRead} from '@shared/lib/bffRead';

export const createRoom = (room: {
  cityId: string | null;
  providerNames: string[];
}) =>
  bffRead(CreateRoomResponseSchema, '/v1/rooms', {
    method: 'POST',
    body: {
      providerNames: room.providerNames,
      ...(room.cityId !== null && {cityId: room.cityId}),
    },
  });
