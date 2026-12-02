import React from 'react';
import {
  AnimeWorldCatalogView,
  type AnimeWorldCatalogTab,
} from '@/src/components/AnimeWorldCatalogView';

interface ServerCatalogPageProps {
  animeWorldDefaultTab?: AnimeWorldCatalogTab;
  presetFormat?: 'MOVIE' | 'TV';
  heading: string;
  subheading: string;
}

export const ServerCatalogPage: React.FC<ServerCatalogPageProps> = ({
  animeWorldDefaultTab = 'home',
}) => {
  return <AnimeWorldCatalogView defaultTab={animeWorldDefaultTab} />;
};
