-- Two views, like a shooter:
--   "normal": Roblox's own third-person camera behind the character (right-drag, touch or stick to look).
--   "first":  first person (the mouse is locked and looks around); your arms and what you hold stay visible.
-- The camera distance is fixed in the normal view, because the mouse wheel changes the hotbar.
-- Whenever another script takes the camera (photo mode, the death screen, the shop) it sets the camera type
-- to Scriptable; the first-person lock is then released until the camera comes back.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Cam = {}
Cam.mode = "normal"
local DIST = 12
local changed = Instance.new("BindableEvent")
Cam.changed = changed.Event

function Cam.toggle()
	Cam.mode = Cam.mode == "normal" and "first" or "normal"
	changed:Fire(Cam.mode)
end

-- is the player looking through their own eyes right now?
function Cam.firstPerson()
	return Players.LocalPlayer.CameraMode == Enum.CameraMode.LockFirstPerson
end

local ARM = { LeftUpperArm = true, LeftLowerArm = true, LeftHand = true, RightUpperArm = true, RightLowerArm = true, RightHand = true }

function Cam.start()
	local player = Players.LocalPlayer
	local applied
	local function normalZoom()
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMaxZoomDistance = DIST
		player.CameraMinZoomDistance = DIST
	end
	local function firstZoom()
		player.CameraMinZoomDistance = 0.5
		player.CameraMode = Enum.CameraMode.LockFirstPerson
	end
	RunService:BindToRenderStep("StraysCamera", Enum.RenderPriority.Camera.Value + 2, function()
		local cam = workspace.CurrentCamera
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if not cam then return end
		local want = "normal"
		if Cam.mode == "first" and cam.CameraType == Enum.CameraType.Custom and hum and hum.Health > 0 then want = "first" end
		if want ~= applied then
			applied = want
			local ok = pcall(want == "first" and firstZoom or normalZoom)
			if not ok then applied = nil end
		end
		if want ~= "first" or not char then return end
		-- Roblox hides the whole body in first person: bring the arms and the held things back
		for _, p in ipairs(char:GetChildren()) do
			if p:IsA("BasePart") and ARM[p.Name] then
				p.LocalTransparencyModifier = 0
			elseif p.Name == "HeldCopy" or p.Name == "OffhandLamp" then
				for _, d in ipairs(p:GetDescendants()) do
					if d:IsA("BasePart") then d.LocalTransparencyModifier = 0 end
				end
			end
		end
	end)
end

return Cam
