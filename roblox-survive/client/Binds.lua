-- The player's own controls on this device: which key or controller button does what, and where the phone
-- buttons sit. Loaded from the player attribute "Controls" (JSON, set by the server from the profile) and
-- sent back with the "saveControls" action.
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Controls = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Controls"))

local B = {}
B.capturing = false -- the settings window is waiting for a key: nothing else should react
local data = Controls.sanitize(nil)
local changed = Instance.new("BindableEvent")
B.changed = changed.Event
local sender -- function(json) set by the UI

local function load()
	local raw = Players.LocalPlayer:GetAttribute("Controls")
	if type(raw) ~= "string" then return end
	local ok, t = pcall(HttpService.JSONDecode, HttpService, raw)
	if ok then
		data = Controls.sanitize(t)
		changed:Fire()
	end
end

local loaded = false
function B.start(send)
	sender = send
	if loaded then return end
	loaded = true
	load()
	Players.LocalPlayer:GetAttributeChangedSignal("Controls"):Connect(load)
end

local function save()
	changed:Fire()
	if sender then sender(HttpService:JSONEncode(data)) end
end

-- dev: "kb" or "pad"
function B.get(id, dev)
	local v = data[dev][id]
	if v == nil then v = Controls.BY[id][dev] end
	return v
end

-- the EnumItem of a binding, or nil
function B.code(name)
	if not name or name == "" then return nil end
	if string.sub(name, 1, 11) == "MouseButton" then
		local ok, v = pcall(function() return Enum.UserInputType[name] end)
		return ok and v or nil
	end
	local ok, v = pcall(function() return Enum.KeyCode[name] end)
	return ok and v or nil
end

-- the name this input would be bound as, and on which device
function B.nameOf(input)
	local t = input.UserInputType
	if t == Enum.UserInputType.MouseButton2 or t == Enum.UserInputType.MouseButton3 then return t.Name, "kb" end
	if t == Enum.UserInputType.Keyboard then return input.KeyCode.Name, "kb" end
	if string.find(t.Name, "Gamepad") then return input.KeyCode.Name, "pad" end
	return nil
end

-- which action this input triggers
function B.actionOf(input)
	local name, dev = B.nameOf(input)
	if not name or name == "Unknown" then return nil end
	for _, a in ipairs(Controls.ACTIONS) do
		if B.get(a.id, dev) == name then return a.id, dev end
	end
	return nil
end

-- bind `name` to `id`; whoever had it before gets the old binding of `id` (a swap, never two on one key)
function B.set(id, dev, name)
	local old = B.get(id, dev)
	for _, a in ipairs(Controls.ACTIONS) do
		if a.id ~= id and B.get(a.id, dev) == name then data[dev][a.id] = old end
	end
	data[dev][id] = name
	save()
end

function B.reset(dev)
	data[dev] = {}
	save()
end

function B.hud(id)
	local v = data.hud[id]
	return v and v[1] or 0, v and v[2] or 0
end

function B.setHud(id, x, y)
	data.hud[id] = (x ~= 0 or y ~= 0) and { math.floor(x), math.floor(y) } or nil
end

function B.saveHud() save() end

function B.resetHud()
	data.hud = {}
	save()
end

local SHORT = {
	One = "1", Two = "2", Three = "3", Four = "4", Five = "5", Six = "6", Seven = "7", Eight = "8", Nine = "9", Zero = "0",
	MouseButton2 = "RMB", MouseButton3 = "MMB", LeftControl = "Ctrl", RightControl = "RCtrl", LeftShift = "Shift",
	RightShift = "RShift", LeftAlt = "Alt", RightAlt = "RAlt", Return = "Enter", Backquote = "`",
	ButtonA = "A", ButtonB = "B", ButtonX = "X", ButtonY = "Y", ButtonL1 = "L1", ButtonR1 = "R1", ButtonL2 = "L2",
	ButtonR2 = "R2", ButtonL3 = "L3", ButtonR3 = "R3", DPadUp = "D-Up", DPadDown = "D-Down", DPadLeft = "D-Left",
	DPadRight = "D-Right",
}
function B.label(name)
	if not name or name == "" then return "-" end
	return SHORT[name] or name
end

return B
