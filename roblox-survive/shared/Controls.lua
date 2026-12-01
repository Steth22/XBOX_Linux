-- The controls a player can change, their defaults, and the check on what gets saved.
-- A binding is the name of a KeyCode, or "MouseButton2" / "MouseButton3"; "" means nothing.
local C = {}

-- in the order the settings window lists them
C.ACTIONS = {
	{ id = "bag", kb = "Tab", pad = "ButtonY" },
	{ id = "menu", kb = "T", pad = "DPadDown" },
	{ id = "map", kb = "M", pad = "DPadRight" },
	{ id = "index", kb = "Z", pad = "DPadLeft" },
	{ id = "skills", kb = "K", pad = "DPadUp" },
	{ id = "camera", kb = "V", pad = "ButtonR3" },
	{ id = "interact", kb = "E", pad = "ButtonX" },
	{ id = "use", kb = "MouseButton2", pad = "ButtonL2" },
	{ id = "drop", kb = "Q", pad = "ButtonL3" },
	{ id = "offhand", kb = "F", pad = "" },
	{ id = "prev", kb = "", pad = "ButtonL1" },
	{ id = "next", kb = "", pad = "ButtonR1" },
	{ id = "slot1", kb = "One", pad = "" },
	{ id = "slot2", kb = "Two", pad = "" },
	{ id = "slot3", kb = "Three", pad = "" },
	{ id = "slot4", kb = "Four", pad = "" },
	{ id = "slot5", kb = "Five", pad = "" },
}
C.BY = {}
for _, a in ipairs(C.ACTIONS) do C.BY[a.id] = a end

-- the on-screen buttons a phone player can drag somewhere else
C.HUD = { bag = true, skills = true, camera = true, map = true, index = true, menu = true, hotbar = true, minimap = true }

-- keeps only what we understand (what comes from a client or the data store is never trusted)
function C.sanitize(t)
	local out = { kb = {}, pad = {}, hud = {} }
	if type(t) ~= "table" then return out end
	for _, dev in ipairs({ "kb", "pad" }) do
		if type(t[dev]) == "table" then
			for id, name in pairs(t[dev]) do
				if C.BY[id] and type(name) == "string" and #name <= 24 and string.match(name, "^%w*$") then out[dev][id] = name end
			end
		end
	end
	if type(t.hud) == "table" then
		for id, v in pairs(t.hud) do
			if C.HUD[id] and type(v) == "table" then
				local x, y = tonumber(v[1]), tonumber(v[2])
				if x and y and x == x and y == y then out.hud[id] = { math.clamp(math.floor(x), -3000, 3000), math.clamp(math.floor(y), -3000, 3000) } end
			end
		end
	end
	return out
end

return C
