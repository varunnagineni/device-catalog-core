import { DeviceType } from "./DeviceType";
import { IDeviceModel } from "./IDeviceModel";

export interface IDevice {
    id?:         number;
    name:        string;
    url:         string;
    description: string;
    type:        DeviceType;
    models:      IDeviceModel[];
    scrapedAt?:  Date;
}