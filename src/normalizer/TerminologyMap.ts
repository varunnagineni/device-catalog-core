import { DeviceType } from '../models/DeviceType';

export const TerminologyMap = new Map<string, DeviceType>([
    // Pacer
    ['crt-p',                                              DeviceType.Pacer],
    ['cardiac resynchronization therapy pacemaker',        DeviceType.Pacer],
    ['cardiac resynchronization therapy - pacemaker',      DeviceType.Pacer],
    ['pacemaker',                                          DeviceType.Pacer],
    ['pacing systems',                                     DeviceType.Pacer],

    // Loop (ICM)
    ['implantable cardiac monitor',                        DeviceType.Loop],
    ['icm',                                                DeviceType.Loop],
    ['cardiac monitoring',                                 DeviceType.Loop],

    // ICD
    ['crt-d',                                              DeviceType.ICD],
    ['cardiac resynchronization therapy defibrillator',    DeviceType.ICD],
    ['cardiac resynchronization therapy - defibrillator',  DeviceType.ICD],
    ['implantable cardioverter defibrillator',             DeviceType.ICD],
    ['implantable cardioverter defibrillators',            DeviceType.ICD],
    ['icd',                                                DeviceType.ICD],
    ['defibrillators',                                     DeviceType.ICD],
    ['defibrillator',                                      DeviceType.ICD],
]);

