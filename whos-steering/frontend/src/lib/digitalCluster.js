import {clusterPhotoGroups} from './clusterPhotoViews';
import CLUSTER_OFFER from './digitalClusterOffer.json';
export {CLUSTER_OFFER};
export const CLUSTER_PATH = '/products/audi-a6-a7-digital-instrument-cluster';
export const CLUSTER_IMAGE = '/products/digital-instrument-cluster/reframed/cluster-6770.jpg';
export const CLUSTER_NAME = 'Audi A6/A7 Digital Instrument Cluster';
export const CLUSTER_PRODUCT = 'audi-a6-a7-c7-digital-cluster';
export const CLUSTER_VIEW_GROUPS = clusterPhotoGroups;
export const CLUSTER_VIEWS = CLUSTER_VIEW_GROUPS.flatMap(group => group.views);
