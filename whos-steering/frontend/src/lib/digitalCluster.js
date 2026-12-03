import {clusterPhotoGroups} from './clusterPhotoViews';
import CLUSTER_OFFER from './digitalClusterOffer.json';
export {CLUSTER_OFFER};
export const CLUSTER_PATH = '/products/audi-a6-a7-digital-instrument-cluster';
export const CLUSTER_IMAGE = '/products/digital-instrument-cluster/cluster.png';
export const CLUSTER_NAME = 'Audi A6/A7 Digital Instrument Cluster';
export const CLUSTER_PRODUCT = 'audi-a6-a7-c7-digital-cluster';
export const CLUSTER_FEATURES = [
  {id:'display',label:'Display & themes',short:'12.3-inch IPS · Four themes',x:30,y:43,scale:2.05,title:'A new view of every drive.',description:'A 12.3-inch IPS HD display with 1920 × 720 resolution and 2K visual support brings your vehicle data into focus. Switch between four digital cockpit themes to suit your drive.',options:['Sport','Classic','Map','Tech'],detail:'A dedicated automotive Linux operating system delivers fast boot times and a responsive interface.'},
  {id:'connectivity',label:'Connected cockpit',short:'Wireless navigation & media',x:50,y:42,scale:2.55,title:'Your phone. Front and center.',description:'Wireless Apple CarPlay, Android Auto, AirPlay and HiCar bring navigation, music and voice assistants into the digital cockpit.',options:['Apple CarPlay','Android Auto','AirPlay','HiCar'],detail:'HDMI input supports screen mirroring and external video sources. Factory HUD projection and high-definition reversing camera input are supported.'},
  {id:'integration',label:'Factory integration',short:'MLB platform · OEM fit',x:71,y:43,scale:2.05,title:'Made to feel right at home.',description:'Engineered for the Audi MLB platform — A6/A7 C7 (4G8), model years 2012–2018 — with synchronization to the original electronic protocols and vehicle bus system.',options:['Steering wheel controls','Factory menus & settings','Vehicle safety alerts','Original mainboard retained'],detail:'Retains the factory motherboard, vehicle information and diagnostic history. Fits the original mounting points without modifying the dashboard structure or wiring harnesses.'},
];

const feature = (id,label,short,x,y,title,description,options,detail,scale=2.25) => ({id,label,short,x,y,title,description,options,detail,scale});
const layoutMenu = feature('layout-menu','Layout selection','Explore the display styles',29,39,'A cockpit to suit your drive.','The on-screen menu lets you explore different gauge presentations. This photograph shows the cluster’s layout-selection menu.',['Sport','Classic','Map','Tech'],'The product offers four digital UI themes, with different gauge presentations shown across these photos.');
const vehicleGraphic = feature('vehicle-graphic','Vehicle display','Factory data at a glance',68,42,'Keep your Audi in view.','The vehicle graphic sits alongside your driving information, giving the digital cockpit a familiar focal point.',['Vehicle display','Original vehicle information','Factory safety alerts'],'The cluster retains the original factory mainboard, vehicle data and diagnostic history.');
const originalViews = [
 {id:'overview',label:'Twin-dial overview',image:CLUSTER_IMAGE,alt:'Audi digital instrument cluster with twin circular gauges and center media display',source:'5164134872.jpg',features:CLUSTER_FEATURES},
 {id:'media',label:'Media & controls',image:'/products/digital-instrument-cluster/media.png',alt:'Audi digital cluster photograph showing the Media screen between twin gauges',source:'5164130935.jpg',features:[
  feature('media-screen','Media display','Music in the center display',49,43,'Your music, in view.','The center Media screen keeps playback information between the gauges. Wireless phone integration brings music and voice assistants into the cockpit.',['Apple CarPlay','Android Auto','AirPlay','HiCar'],'Original steering wheel controls remain supported.',2.55),
  feature('shortcut-bar','Display shortcuts','Media, phone & navigation',51,22,'Find your next function.','The top bar groups the cluster’s function icons, including media, phone and navigation.',['Media','Phone','Navigation'],'The dedicated automotive Linux system provides a responsive interface.'),
  feature('driving-gauges','Driving gauges','Speed & engine information',71,43,'Familiar information. Fresh clarity.','Twin circular gauges place speed and engine information on the 12.3-inch IPS HD display.',['12.3-inch IPS','1920 × 720 resolution','2K visual support'],'Factory protocol synchronization preserves the vehicle’s original functions.')
 ]},
 {id:'navigation',label:'Navigation & HDMI',image:'/products/digital-instrument-cluster/navigation.png',alt:'Audi cluster with a navigation display area, angular engine gauge and vehicle graphic',source:'5164281941.jpg',features:[
  feature('navigation-area','Navigation display area','Navigation & external input',29,43,'Make room for your route.','This view shows the navigation display area and HDMI layout controls. Wireless Apple CarPlay and Android Auto provide access to phone navigation.',['Wireless navigation','HDMI input','Screen mirroring'],'The supplied photo shows the HDMI input disconnected; it is a layout example rather than an active map.'),
  feature('angular-gauge','Angular gauge layout','A different driving perspective',48,38,'Change your perspective.','An angular engine gauge and a central digital speed readout give this cockpit layout a different visual character.',['Engine information','Digital speed','Configurable UI themes'],'Use More features to explore the other photographed gauge layouts.'),
  {...vehicleGraphic,id:'navigation-vehicle'}
 ]},
 {id:'tracks',label:'Track-style display',image:'/products/digital-instrument-cluster/tracks.png',alt:'Audi cluster showing the Avant-garde tracks menu selection, twin vertical gauges and vehicle graphic',source:'5164289841.jpg',features:[
  {...layoutMenu,id:'tracks-menu'},
  feature('track-gauges','Track-style gauges','Vertical gauges & digital speed',48,44,'A sharper view of the drive.','This photographed layout uses two vertical gauge tracks around the digital speed readout.',['Vertical gauge tracks','Central speed readout','Theme selection'],'Choose the display presentation that suits your driving preference.'),
  {...vehicleGraphic,id:'tracks-vehicle'}
 ]},
 {id:'minimal',label:'Minimal digital display',image:'/products/digital-instrument-cluster/minimal.png',alt:'Audi cluster with a minimal horizontal gauge layout and Avant-garde numbers selected in the theme menu',source:'5164301499.jpg',features:[
  feature('minimal-rpm','Engine information','A clean horizontal view',28,45,'Keep the essentials in sight.','A horizontal engine-information scale gives this photographed display a clean, pared-back appearance.',['Engine information','Digital presentation','12.3-inch IPS display'],'The available UI themes let you change how the cockpit presents your driving data.'),
  {...layoutMenu,id:'minimal-menu',x:49,y:40},
  feature('minimal-speed','Digital speed','Clear, direct driving data',65,55,'Clarity at a glance.','The digital speed readout appears beneath a simple horizontal speed scale in this layout.',['Digital speed','Horizontal scale','HD display'],'Factory vehicle-data synchronization keeps the original information available.')
 ]},
 {id:'single-dial',label:'Single-dial display',image:'/products/digital-instrument-cluster/single-dial.png',alt:'Audi cluster showing a large single circular gauge, layout-selection menu and vehicle graphic',source:'5164301503.jpg',features:[
  {...layoutMenu,id:'single-dial-menu'},
  feature('central-dial','Central dial','One bold focal point',49,45,'Put the drive at the center.','This photograph shows a large central circular gauge with the digital speed readout inside it.',['Central circular gauge','Integrated speed readout','Alternative UI layouts'],'Explore the other photos with More features to compare the different presentations.'),
  {...vehicleGraphic,id:'single-dial-vehicle'}
 ]},
 {id:'settings',label:'Settings & connectivity',image:'/products/digital-instrument-cluster/settings.png',alt:'Audi cluster settings menu showing car color, LHD/RHD configuration, English language, Bluetooth and Wi-Fi',source:'5168332098.jpg',features:[
  feature('vehicle-settings','Vehicle configuration','Car color & driving position',44,33,'Make the cockpit your own.','The photographed settings menu includes car color and LHD/RHD configuration alongside the cluster’s other preferences.',['Car color','LHD/RHD configuration','Factory settings support'],'The unit is engineered for the Audi A6/A7 C7 / 4G8 MLB platform, 2012–2018.'),
  feature('language-settings','Language settings','English shown in the menu',55,42,'Set your display preferences.','The settings screen shows English selected under Language. Cluster preferences are presented through the digital menu.',['Language menu','English selected','On-screen settings'],'Original steering wheel controls and factory menus remain supported.'),
  feature('wireless-settings','Wireless connections','Bluetooth & Wi-Fi settings',44,51,'Connect your digital cockpit.','Bluetooth and Wi-Fi connection entries are visible in the settings menu. The cluster supports wireless smartphone integration.',['Apple CarPlay','Android Auto','AirPlay','HiCar'],'Use your phone for navigation, music and voice assistants.',2.5)
 ]},
 {id:'vehicle-status',label:'Vehicle status & alerts',image:'/products/digital-instrument-cluster/vehicle-status.png',alt:'Audi twin-gauge cluster showing a center vehicle graphic and a warning icon in the upper status bar',source:'5168332137.jpg',features:[
  feature('status-alerts','Status & safety alerts','Original factory information',49,21,'Keep the important signals.','The top status bar includes the cluster’s function and warning icons. Original factory safety alerts remain supported.',['Factory alerts','Vehicle information','Protocol synchronization'],'The warning icon visible in the photograph is part of the supplied display example.'),
  {...vehicleGraphic,id:'center-vehicle',x:50,y:43},
  feature('factory-fit','OEM integration','Original mainboard retained',71,43,'An upgrade that fits your Audi.','The system retains the factory motherboard and original vehicle information while fitting the original dashboard mounting points.',['Original mainboard','Diagnostic history','Factory mounting points'],'Plug-and-play installation requires no modification to the dashboard structure or wiring harnesses.')
 ]},
];


const photoViews = clusterPhotoGroups.flatMap(group => group.views);
const replacementIds = new Set(photoViews.map(view => view.id));

export const CLUSTER_VIEW_GROUPS = [
 {label:'System overview', views:originalViews.filter(view => !replacementIds.has(view.id))},
 ...clusterPhotoGroups,
];
export const CLUSTER_VIEWS = CLUSTER_VIEW_GROUPS.flatMap(group => group.views);
