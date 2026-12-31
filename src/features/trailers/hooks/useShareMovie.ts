import Share from 'react-native-share';
import {shareUrl, webUrl} from '../model/trailer';

// The web link works for everyone. The app link opens the movie in the app.
export const useShareMovie = (movieId: number, title: string) => () => {
  // The promise rejects when the user closes the share sheet.
  Share.open({
    title,
    message: `${title}\n${shareUrl(movieId, title)}`,
    url: webUrl(movieId),
  }).catch(() => undefined);
};
