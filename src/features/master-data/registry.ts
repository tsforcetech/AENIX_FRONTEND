/**
 * Live master registry — FE-INT-02-A. One entry per /api/v1/master resource that the generic
 * contract-driven screen serves. Source: AENIX backend 6b001de
 *   backend/src/Aenix.Modules/Masters/Endpoints/MasterEndpoints.cs (M = line in that file)
 *   backend/src/Aenix.Modules/Masters/Endpoints/ExtendedMasterEndpoints.cs (E = line; lifecycle L991–L1006)
 * Request bodies come from the canonical contract (src/shared/contract/schemas.json).
 * Permission codes are UX only — the server authorises every call.
 */

export interface LookupSpec {
  /** Master resource key (see MASTER_RESOURCES) providing the options. */
  resource: string;
  /** Field of the option record sent to the server. */
  value: string;
}

export interface MasterResource {
  key: string;
  title: string;
  /** FSD requirement IDs (AENIX_Masters_FSD_v2.2). */
  ids: string[];
  group:
    | 'Organisation'
    | 'Geography & currency'
    | 'Tax'
    | 'Parties & services'
    | 'Documents'
    | 'Transport & fleet';
  path: string;
  view: string;
  manage: string;
  /** Contract schema for POST (create). */
  create?: string;
  /** Contract schema for PUT /{id} (update) — only where the server registers PUT. */
  update?: string;
  /** POST /{id}/deactivate registered. */
  deactivate?: boolean;
  /** POST /{id}/activate registered. */
  activate?: boolean;
  /** List envelope: plain array or PagedResult {items,totalCount,pageNumber,pageSize}. */
  paged?: boolean;
  /** Field used as the record's identity column and label. */
  codeField: string;
  nameField: string;
  /** Active flag: boolean `isActive` or string `status` ("Active"/"Inactive"). */
  activeField: 'isActive' | 'status' | null;
  /** Extra columns shown in the list (beyond code, name, status). */
  columns?: string[];
  /** Fields rendered as select lists fed by another master. */
  lookups?: Record<string, LookupSpec>;
  /** Fixed allowed values from server validation. */
  choices?: Record<string, readonly string[]>;
  /** Fields never shown in the form (server-owned or edited elsewhere); sent unchanged on update. */
  hidden?: string[];
  source: string;
}

const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };
const COUNTRY: LookupSpec = { resource: 'countries', value: 'isoAlpha2' };
const UOM: LookupSpec = { resource: 'uoms', value: 'code' };
const EMPLOYEE: LookupSpec = { resource: 'employees', value: 'id' };
const DIVISION: LookupSpec = { resource: 'divisions', value: 'id' };
const DEPARTMENT: LookupSpec = { resource: 'departments', value: 'id' };
const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };
const BRANCH: LookupSpec = { resource: 'branches', value: 'id' };
const LOCATION: LookupSpec = { resource: 'transport-locations', value: 'id' };

export const MASTER_RESOURCES: readonly MasterResource[] = [
  // ---------------- Organisation ----------------
  {
    key: 'branches',
    title: 'Branches',
    ids: ['M002'],
    group: 'Organisation',
    path: '/api/v1/master/branches',
    view: 'master.branch.view',
    manage: 'master.branch.manage',
    create: 'CreateBranchRequest',
    update: 'UpdateBranchRequest',
    deactivate: true,
    paged: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['city', 'phone', 'email'],
    source: 'MasterEndpoints.cs M166–M367',
  },
  {
    key: 'divisions',
    title: 'Business divisions',
    ids: ['M006'],
    group: 'Organisation',
    path: '/api/v1/master/divisions',
    view: 'master.org.view',
    manage: 'master.org.manage',
    create: 'CreateBusinessDivisionRequest',
    update: 'UpdateDivisionRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['defaultCostCentreCode'],
    source: 'ExtendedMasterEndpoints.cs E107, E114, E1008, lifecycle E991',
  },
  {
    key: 'departments',
    title: 'Departments',
    ids: ['M003'],
    group: 'Organisation',
    path: '/api/v1/master/departments',
    view: 'master.org.view',
    manage: 'master.org.manage',
    create: 'CreateDepartmentRequest',
    update: 'UpdateDepartmentRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['divisionId'],
    lookups: { divisionId: DIVISION, parentDepartmentId: DEPARTMENT, managerEmployeeId: EMPLOYEE },
    source: 'ExtendedMasterEndpoints.cs E164, E171, E1036, lifecycle E993',
  },
  {
    key: 'designations',
    title: 'Designations',
    ids: ['M005'],
    group: 'Organisation',
    path: '/api/v1/master/designations',
    view: 'master.org.view',
    manage: 'master.org.manage',
    create: 'CreateDesignationRequest',
    update: 'UpdateDesignationRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['description'],
    source: 'ExtendedMasterEndpoints.cs E136, E143, E1021, lifecycle E992',
  },
  {
    key: 'employees',
    title: 'Employees',
    ids: ['M004'],
    group: 'Organisation',
    path: '/api/v1/master/employees',
    view: 'master.org.view',
    manage: 'master.org.manage',
    create: 'CreateEmployeeRequest',
    update: 'UpdateEmployeeRequest',
    deactivate: true,
    codeField: 'employeeCode',
    nameField: 'fullName',
    activeField: 'status',
    columns: ['designationId', 'departmentId', 'workEmail'],
    lookups: {
      designationId: { resource: 'designations', value: 'id' },
      departmentId: DEPARTMENT,
      divisionId: DIVISION,
      managerEmployeeId: EMPLOYEE,
    },
    source: 'ExtendedMasterEndpoints.cs E194, E201, E1051, lifecycle E994',
  },
  {
    key: 'warehouses',
    title: 'Warehouses',
    ids: ['M049'],
    group: 'Organisation',
    path: '/api/v1/master/warehouses',
    view: 'master.warehouse.view',
    manage: 'master.warehouse.manage',
    create: 'CreateWarehouseRequest',
    update: 'UpdateWarehouseRequest',
    deactivate: true,
    paged: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['branchCode', 'warehouseType', 'city'],
    lookups: {
      branchCode: { resource: 'branches', value: 'code' },
      vendorCode: { resource: 'vendors', value: 'code' },
    },
    source: 'MasterEndpoints.cs M432–M775',
  },
  // ---------------- Geography & currency ----------------
  {
    key: 'countries',
    title: 'Countries',
    ids: ['M008'],
    group: 'Geography & currency',
    path: '/api/v1/master/countries',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateCountryRequest',
    codeField: 'isoAlpha2',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['callingCode', 'defaultCurrencyCode'],
    lookups: { defaultCurrencyCode: CURRENCY },
    source: 'ExtendedMasterEndpoints.cs E236, E243',
  },
  {
    key: 'states',
    title: 'States / emirates',
    ids: ['M009'],
    group: 'Geography & currency',
    path: '/api/v1/master/states',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateStateRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['countryCode'],
    lookups: { countryCode: COUNTRY },
    source: 'ExtendedMasterEndpoints.cs E262, E269',
  },
  {
    key: 'cities',
    title: 'Cities',
    ids: ['M010'],
    group: 'Geography & currency',
    path: '/api/v1/master/cities',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateCityRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['countryCode', 'stateCode'],
    lookups: { countryCode: COUNTRY, stateCode: { resource: 'states', value: 'code' } },
    source: 'ExtendedMasterEndpoints.cs E277, E284',
  },
  {
    key: 'currencies',
    title: 'Currencies',
    ids: ['M059'],
    group: 'Geography & currency',
    path: '/api/v1/master/currencies',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateCurrencyRequest',
    codeField: 'isoCode',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['symbol', 'minorUnitPrecision', 'isBaseCurrency'],
    source: 'ExtendedMasterEndpoints.cs E582, E589',
  },
  {
    key: 'exchange-rates',
    title: 'Exchange rates',
    ids: ['M060'],
    group: 'Geography & currency',
    path: '/api/v1/master/exchange-rates',
    view: 'tax.config.view',
    manage: 'tax.config.manage',
    create: 'CreateExchangeRateRequest',
    // List model ExchangeRateMaster uses from/to + effectiveDateUtc (request uses source/target).
    codeField: 'fromCurrencyCode',
    nameField: 'toCurrencyCode',
    activeField: 'isActive',
    columns: ['effectiveDateUtc', 'rate', 'rateType', 'source'],
    lookups: { sourceCurrencyCode: CURRENCY, targetCurrencyCode: CURRENCY },
    source: 'ExtendedMasterEndpoints.cs E599, E606',
  },
  {
    key: 'uoms',
    title: 'Units of measure',
    ids: ['M054'],
    group: 'Geography & currency',
    path: '/api/v1/master/uoms',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateUomRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['dimensionClass', 'precision', 'symbol'],
    lookups: { standardUnitCode: UOM },
    source: 'ExtendedMasterEndpoints.cs E621, E628',
  },
  {
    key: 'uom-conversions',
    title: 'UOM conversions',
    ids: ['M055'],
    group: 'Geography & currency',
    path: '/api/v1/master/uom-conversions',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateUomConversionRequest',
    codeField: 'fromUomCode',
    nameField: 'toUomCode',
    activeField: 'isActive',
    columns: ['factor', 'precision', 'validFrom', 'validTo'],
    lookups: { fromUomCode: UOM, toUomCode: UOM },
    source: 'ExtendedMasterEndpoints.cs E636, E643',
  },
  // ---------------- Tax ----------------
  {
    key: 'vat-types',
    title: 'VAT types',
    ids: ['M063'],
    group: 'Tax',
    path: '/api/v1/master/vat-types',
    view: 'tax.config.view',
    manage: 'tax.config.manage',
    create: 'CreateVatTypeRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['calculationBasis', 'legalTreatment', 'direction'],
    choices: {
      calculationBasis: ['Total', 'Profit', 'Cost', 'None'],
      legalTreatment: ['Standard', 'ZeroRated', 'Exempt', 'OutsideScope', 'ReverseCharge'],
    },
    source: 'ExtendedMasterEndpoints.cs E15–E16, E653, E660, lifecycle E998',
  },
  {
    key: 'vat-rates',
    title: 'VAT rates',
    ids: ['M064'],
    group: 'Tax',
    path: '/api/v1/master/vat-rates',
    view: 'tax.config.view',
    manage: 'tax.config.manage',
    create: 'CreateVatRateRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['jurisdiction', 'percentage', 'effectiveFrom', 'effectiveTo'],
    lookups: { vatTypeId: { resource: 'vat-types', value: 'id' } },
    source: 'ExtendedMasterEndpoints.cs E678, E685, lifecycle E999',
  },
  // ---------------- Parties & services ----------------
  {
    key: 'company-types',
    title: 'Company types',
    ids: ['M015'],
    group: 'Parties & services',
    path: '/api/v1/master/company-types',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateCompanyTypeRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['jurisdiction'],
    source: 'ExtendedMasterEndpoints.cs E292, E299',
  },
  {
    key: 'industries',
    title: 'Industries',
    ids: ['M017'],
    group: 'Parties & services',
    path: '/api/v1/master/industries',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreateIndustryRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['parentIndustryId'],
    lookups: { parentIndustryId: { resource: 'industries', value: 'id' } },
    source: 'ExtendedMasterEndpoints.cs E307, E314',
  },
  {
    key: 'vendor-categories',
    title: 'Vendor categories',
    ids: ['M014'],
    group: 'Parties & services',
    path: '/api/v1/master/vendor-categories',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    create: 'CreatePartyCategoryRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['serviceClassification', 'postingProfileCode'],
    // The vendor-category create handler ignores the price list (E420); no price-list master exists here yet.
    hidden: ['defaultPriceListId'],
    source: 'ExtendedMasterEndpoints.cs E413, E420, lifecycle E996',
  },
  {
    key: 'service-categories',
    title: 'Service categories',
    ids: ['M028'],
    group: 'Parties & services',
    path: '/api/v1/master/service-categories',
    view: 'master.service.view',
    manage: 'master.service.manage',
    create: 'CreateServiceCategoryRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['parentCategoryId', 'divisionId'],
    lookups: { parentCategoryId: { resource: 'service-categories', value: 'id' }, divisionId: DIVISION },
    source: 'ExtendedMasterEndpoints.cs E428, E435, lifecycle E997',
  },
  {
    key: 'execution-methods',
    title: 'Execution methods',
    ids: ['M090'],
    group: 'Parties & services',
    path: '/api/v1/master/execution-methods',
    view: 'master.reference.view',
    manage: 'master.reference.manage',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    source: 'ExtendedMasterEndpoints.cs E834 (read-only)',
  },
  // ---------------- Documents ----------------
  {
    key: 'document-categories',
    title: 'Document categories',
    ids: ['M071'],
    group: 'Documents',
    path: '/api/v1/master/document-categories',
    view: 'document.config.view',
    manage: 'document.config.manage',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    source: 'ExtendedMasterEndpoints.cs E707 (read-only)',
  },
  {
    key: 'document-types',
    title: 'Document types',
    ids: ['M072'],
    group: 'Documents',
    path: '/api/v1/master/document-types',
    view: 'document.config.view',
    manage: 'document.config.manage',
    create: 'CreateDocumentTypeRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['categoryId', 'requiresExpiryDate', 'isConfidential'],
    lookups: { categoryId: { resource: 'document-categories', value: 'id' } },
    source: 'ExtendedMasterEndpoints.cs E714, E721, lifecycle E1000',
  },
  {
    key: 'party-document-requirements',
    title: 'Party document requirements',
    ids: ['M074'],
    group: 'Documents',
    path: '/api/v1/master/party-document-requirements',
    view: 'document.config.view',
    manage: 'document.config.manage',
    create: 'CreatePartyDocumentRequirementRequest',
    codeField: 'partyType',
    nameField: 'applicableStage',
    activeField: 'isActive',
    columns: ['documentTypeId', 'partyCategoryCode', 'isRequired'],
    lookups: { documentTypeId: { resource: 'document-types', value: 'id' } },
    source: 'ExtendedMasterEndpoints.cs E790, E797',
  },
  {
    key: 'document-print-formats',
    title: 'Document print formats',
    ids: ['M075'],
    group: 'Documents',
    path: '/api/v1/master/document-print-formats',
    view: 'document.config.view',
    manage: 'document.config.manage',
    create: 'CreateDocumentPrintFormatRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['documentType', 'language', 'isDefault'],
    source: 'ExtendedMasterEndpoints.cs E810, E817, lifecycle E1001',
  },
  // ---------------- Transport & fleet ----------------
  {
    key: 'transport-locations',
    title: 'Transport locations / ports',
    ids: ['M040'],
    group: 'Transport & fleet',
    path: '/api/v1/master/transport-locations',
    view: 'master.freight.view',
    manage: 'master.freight.manage',
    create: 'CreateTransportLocationRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['countryCode', 'locationType', 'unLocode'],
    lookups: {
      countryCode: COUNTRY,
      stateCode: { resource: 'states', value: 'code' },
      cityId: { resource: 'cities', value: 'id' },
    },
    source: 'ExtendedMasterEndpoints.cs E841, E848, lifecycle E1002',
  },
  {
    key: 'routes',
    title: 'Routes',
    ids: ['M041'],
    group: 'Transport & fleet',
    path: '/api/v1/master/routes',
    view: 'master.freight.view',
    manage: 'master.freight.manage',
    create: 'CreateRouteRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['originLocationId', 'destinationLocationId', 'transportMode'],
    lookups: { originLocationId: LOCATION, destinationLocationId: LOCATION, distanceUom: UOM },
    source: 'ExtendedMasterEndpoints.cs E856, E863, lifecycle E1003',
  },
  {
    key: 'vehicles',
    title: 'Vehicles',
    ids: ['M045'],
    group: 'Transport & fleet',
    path: '/api/v1/master/vehicles',
    view: 'master.fleet.view',
    manage: 'master.fleet.manage',
    create: 'CreateVehicleRequest',
    deactivate: true,
    codeField: 'vehicleCode',
    nameField: 'registrationNumber',
    activeField: 'status',
    columns: ['vehicleTypeCode', 'ownershipType', 'operationalSafetyStatus'],
    lookups: {
      vendorId: VENDOR,
      branchId: BRANCH,
      defaultDriverId: { resource: 'drivers', value: 'id' },
      capacityUom: UOM,
      odometerUom: UOM,
    },
    source: 'ExtendedMasterEndpoints.cs E871, E878, lifecycle E1004',
  },
  {
    key: 'drivers',
    title: 'Drivers',
    ids: ['M046'],
    group: 'Transport & fleet',
    path: '/api/v1/master/drivers',
    view: 'master.fleet.view',
    manage: 'master.fleet.manage',
    create: 'CreateDriverRequest',
    deactivate: true,
    codeField: 'driverCode',
    nameField: 'fullName',
    activeField: 'status',
    columns: ['ownershipType', 'licenseNumber', 'licenseExpiry'],
    lookups: { employeeId: EMPLOYEE, vendorId: VENDOR, assignedBranchId: BRANCH },
    source: 'ExtendedMasterEndpoints.cs E903, E910, lifecycle E1005',
  },
  {
    key: 'equipment',
    title: 'Equipment',
    ids: ['M095', 'M043'],
    group: 'Transport & fleet',
    path: '/api/v1/master/equipment',
    view: 'master.fleet.view',
    manage: 'master.fleet.manage',
    create: 'CreateEquipmentRequest',
    deactivate: true,
    codeField: 'code',
    nameField: 'name',
    activeField: 'status',
    columns: ['equipmentTypeCode', 'ownershipType', 'serialOrAssetTag'],
    lookups: {
      ownerVendorId: VENDOR,
      warehouseId: { resource: 'warehouses', value: 'id' },
      capacityUom: UOM,
    },
    source: 'ExtendedMasterEndpoints.cs E973, E980, lifecycle E1006',
  },
  {
    key: 'cost-allocation-profiles',
    title: 'Cost allocation profiles',
    ids: ['M092'],
    group: 'Transport & fleet',
    path: '/api/v1/master/cost-allocation-profiles',
    view: 'master.fleet.view',
    manage: 'master.fleet.manage',
    create: 'CreateCostAllocationProfileRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['resourceScope', 'sourceCostPool', 'allocationBasis'],
    source: 'ExtendedMasterEndpoints.cs E929, E936',
  },
  {
    key: 'driver-allowance-types',
    title: 'Driver allowance types',
    ids: ['M091'],
    group: 'Transport & fleet',
    path: '/api/v1/master/driver-allowance-types',
    view: 'master.fleet.view',
    manage: 'master.fleet.manage',
    create: 'CreateDriverAllowanceTypeRequest',
    codeField: 'code',
    nameField: 'name',
    activeField: 'isActive',
    columns: ['uomCode', 'defaultUnitAmount', 'currency'],
    lookups: { uomCode: UOM, currency: CURRENCY },
    source: 'ExtendedMasterEndpoints.cs E951, E958',
  },
];

/** Paged lookup masters that are not in the generic list (served by their own screens later). */
export const LOOKUP_ONLY: Record<
  string,
  Pick<MasterResource, 'path' | 'view' | 'paged' | 'codeField' | 'nameField'>
> = {
  vendors: {
    path: '/api/v1/master/vendors',
    view: 'master.vendor.view',
    paged: true,
    codeField: 'code',
    nameField: 'name',
  },
};

export function masterResource(key: string): MasterResource | undefined {
  return MASTER_RESOURCES.find((r) => r.key === key);
}
