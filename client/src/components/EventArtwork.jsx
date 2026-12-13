import PropTypes from 'prop-types';
import { useState } from 'react';

const categories = new Map(
  Object.entries({
    music: 'music',
    comedy: 'comedy',
    cinema: 'cinema',
    theatre: 'theatre',
    nightlife: 'nightlife',
    sports: 'sports',
    festivals: 'festivals',
    'food & drink': 'food',
    workshops: 'workshops',
    exhibitions: 'exhibitions',
    social: 'social',
    experiences: 'experiences',
  }),
);

const demoArtwork = new Map(
  Object.entries({
    DEMO_GORILLA_27: 'music',
    DEMO_SAMAY_27: 'comedy',
    DEMO_CINEMA_01: 'cinema',
    DEMO_KRISHN_26: 'theatre',
    DEMO_NYE_BLR: 'nightlife',
    DEMO_ODI_BLR: 'sports',
    DEMO_ANIME_27: 'anime',
    DEMO_BRUNCH_26: 'christmas-brunch',
    DEMO_GINGER_26: 'gingerbread',
    DEMO_BIENNALE_26: 'exhibitions',
    DEMO_SOLO_BLR: 'social',
    DEMO_RED_FORT: 'experiences',
    DEMO_KETCHUP_26: 'ketchup',
    DEMO_JMS_KAVYA_27: 'kavyaraag',
    DEMO_JMS_SID_27: 'sid',
    DEMO_JMS_SALT_27: 'salt',
    DEMO_MAHAKAAL_27: 'mahakaal',
    DEMO_ART_FAIR_27: 'art-fair',
    DEMO_RAAVAN_27: 'raavanleela',
    DEMO_DARAKHT_27: 'darakht',
  }),
);

export function EventArtwork({ event, className = '', eager = false }) {
  const artwork =
    demoArtwork.get(event.eventCode) ?? categories.get(event.category?.trim().toLowerCase());
  const source = artwork ? '/events-art/' + artwork + '.jpg' : '/concert-night.jpg';
  const [failedSource, setFailedSource] = useState(null);

  return (
    <img
      alt=""
      className={'event-photo ' + className}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailedSource(source)}
      src={failedSource === source ? '/concert-night.jpg' : source}
    />
  );
}

EventArtwork.propTypes = {
  event: PropTypes.shape({ eventCode: PropTypes.string, category: PropTypes.string }).isRequired,
  className: PropTypes.string,
  eager: PropTypes.bool,
};
