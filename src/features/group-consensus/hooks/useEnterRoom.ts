import {useMutation} from '@tanstack/react-query';
import {trackEvent} from '@shared/lib/analytics';
import {bffGuestSignIn} from '@shared/lib/bff';
import {logError} from '@shared/lib/telemetry';
import {createRoom} from '../api/roomApi';

// How the user comes to a room: as the host of a new room, or with the
// link of a room. With the link, a user with no account is a guest.
export type RoomEntry =
  | {mode: 'create'; cityId: string | null}
  | {mode: 'join'; roomId: string; signedIn: boolean};

type Entrant = {name: string; services: string[]};

// Makes the room or the session of a guest, then gives the id of the room.
export const useEnterRoom = (
  entry: RoomEntry,
  onEntered: (roomId: string, displayName: string) => void,
) =>
  useMutation({
    // An offline request fails with an error. The default waits, and the
    // button then shows a spinner with no end.
    networkMode: 'always',
    mutationFn: async ({services}: Entrant): Promise<string> => {
      if (entry.mode === 'join') {
        if (!entry.signedIn) {
          await bffGuestSignIn(entry.roomId);
        }
        trackEvent('room_joined', {guest: !entry.signedIn});
        return entry.roomId;
      }
      const room = await createRoom({
        cityId: entry.cityId,
        providerNames: services,
      });
      trackEvent('room_created', {
        services: services.length,
        theatres: entry.cityId !== null,
      });
      return room.roomId;
    },
    onSuccess: (roomId, {name}) => onEntered(roomId, name),
    onError: error => logError(`Room not entered: ${error}`),
  });
